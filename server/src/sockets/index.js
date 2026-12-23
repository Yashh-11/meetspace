import { Server } from 'socket.io';
import { Meeting } from '../models/Meeting.js';
import { Message } from '../models/Message.js';
import { Participant } from '../models/Participant.js';
import { verifyToken } from '../middleware/auth.js';
import { normalizeCode, isValidMeetingCode } from '../utils/code.js';
import { chatSchema, signalSchema, formatZodError } from '../utils/validators.js';
import {
  addPending,
  removePending,
  listPending,
  admitGuest,
  denyGuest,
  revokeAdmission,
  clearMeeting,
} from './lobbyStore.js';

/**
 * Socket.IO layer: presence, chat, waiting room, host controls and WebRTC
 * signaling. Identity and role always come from the verified token — never
 * from anything the client sends.
 */
export function attachSockets(io) {
  // socket.id -> { code, identity, name, role, isHost, media: {audio, video}, handRaised }
  const sessions = new Map();

  function roomSockets(code) {
    return [...(io.sockets.adapter.rooms.get(code) || [])];
  }

  function publicPeers(code) {
    return roomSockets(code)
      .map((id) => sessions.get(id))
      .filter(Boolean)
      .map((s) => ({
        socketId: s.socketId,
        identity: s.identity,
        name: s.name,
        role: s.role,
        isHost: s.isHost,
        media: s.media,
        handRaised: s.handRaised,
      }));
  }

  function broadcastPeers(code) {
    io.to(code).emit('room:peers', publicPeers(code));
  }

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Missing token'));
      const payload = verifyToken(token);
      if (!payload || !['media', 'lobby'].includes(payload.kind)) return next(new Error('Invalid token'));
      const code = normalizeCode(payload.meetingCode);
      if (!isValidMeetingCode(code)) return next(new Error('Invalid meeting code'));
      const meeting = await Meeting.findOne({ code }).lean();
      if (!meeting) return next(new Error('Meeting not found'));
      if (meeting.status === 'ended') return next(new Error('Meeting has ended'));
      socket.data.session = {
        code,
        identity: payload.sub,
        name: payload.name,
        role: payload.role,
        kind: payload.kind,
        isHost: String(meeting.hostId) === String(payload.sub),
        meetingId: String(meeting._id),
      };
      return next();
    } catch (err) {
      return next(err);
    }
  });

  io.on('connection', (socket) => {
    const base = socket.data.session;
    const session = {
      socketId: socket.id,
      ...base,
      media: { audio: true, video: true },
      handRaised: false,
    };
    sessions.set(socket.id, session);

    socket.on('room:join', async (_payload, ack) => {
      if (session.kind !== 'media') {
        if (typeof ack === 'function') ack({ error: 'Waiting for the host to admit you' });
        return;
      }
      const { code } = session;
      const existing = roomSockets(code).filter((id) => id !== socket.id);
      socket.join(code);
      sessions.set(socket.id, session);

      if (typeof ack === 'function') {
        ack({
          peers: existing.map((id) => sessions.get(id)).filter(Boolean).map((s) => ({
            socketId: s.socketId,
            identity: s.identity,
            name: s.name,
            role: s.role,
            isHost: s.isHost,
            media: s.media,
            handRaised: s.handRaised,
          })),
          you: { socketId: socket.id, identity: session.identity, name: session.name, role: session.role, isHost: session.isHost },
        });
      }

      socket.to(code).emit('room:peer-joined', {
        socketId: socket.id,
        identity: session.identity,
        name: session.name,
        role: session.role,
        isHost: session.isHost,
        media: session.media,
        handRaised: false,
      });
      broadcastPeers(code);

      if (session.isHost) {
        socket.emit('lobby:list', listPending(code));
      }
    });

    socket.on('chat:send', async (payload, ack) => {
      const parsed = chatSchema.safeParse(payload);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ error: formatZodError(parsed.error) });
        return;
      }
      const message = await Message.create({
        meetingId: session.meetingId,
        senderId: session.identity.startsWith('guest:') ? null : session.identity,
        senderName: session.name,
        text: parsed.data.text,
      });
      const out = {
        id: String(message._id),
        senderId: message.senderId ? String(message.senderId) : null,
        senderName: message.senderName,
        text: message.text,
        createdAt: message.createdAt,
        socketId: socket.id,
      };
      io.to(session.code).emit('chat:new', out);
      if (typeof ack === 'function') ack({ ok: true, message: out });
    });

    socket.on('media:state', (payload) => {
      if (payload && typeof payload.audio === 'boolean') session.media.audio = payload.audio;
      if (payload && typeof payload.video === 'boolean') session.media.video = payload.video;
      io.to(session.code).emit('room:media', { socketId: socket.id, media: session.media });
    });

    socket.on('hand:raise', (payload) => {
      session.handRaised = Boolean(payload?.raised);
      io.to(session.code).emit('room:hand', { socketId: socket.id, raised: session.handRaised });
    });

    socket.on('reaction:send', (payload) => {
      const emoji = typeof payload?.emoji === 'string' ? payload.emoji.slice(0, 8) : '';
      if (!emoji) return;
      io.to(session.code).emit('reaction:new', { socketId: socket.id, name: session.name, emoji });
    });

    // ---- waiting room (guest side) ----
    socket.on('lobby:request', (payload, ack) => {
      if (session.kind !== 'lobby') {
        if (typeof ack === 'function') ack({ error: 'Not a lobby connection' });
        return;
      }
      const guestName = String(payload?.guestName || session.name || '').trim().slice(0, 80);
      if (!guestName) {
        if (typeof ack === 'function') ack({ error: 'Enter your name' });
        return;
      }
      addPending(session.code, socket.id, guestName);
      const hostSockets = roomSockets(session.code).filter((id) => sessions.get(id)?.isHost);
      for (const id of hostSockets) io.to(id).emit('lobby:request', { socketId: socket.id, guestName, requestedAt: Date.now() });
      if (typeof ack === 'function') ack({ ok: true });
    });

    // ---- waiting room (host side) ----
    socket.on('lobby:admit', (payload, ack) => {
      if (!session.isHost) {
        if (typeof ack === 'function') ack({ error: 'Only the host can admit people' });
        return;
      }
      const entry = admitGuest(session.code, payload?.socketId);
      if (!entry) {
        if (typeof ack === 'function') ack({ error: 'That request is no longer pending' });
        return;
      }
      io.to(entry.socketId).emit('lobby:admitted', { guestName: entry.guestName });
      io.to(session.code).emit('lobby:list', listPending(session.code));
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('lobby:deny', (payload, ack) => {
      if (!session.isHost) {
        if (typeof ack === 'function') ack({ error: 'Only the host can deny people' });
        return;
      }
      const entry = denyGuest(session.code, payload?.socketId);
      if (entry) io.to(entry.socketId).emit('lobby:denied', { guestName: entry.guestName });
      io.to(session.code).emit('lobby:list', listPending(session.code));
      if (typeof ack === 'function') ack({ ok: true });
    });

    // ---- host controls ----
    socket.on('host:remove', (payload, ack) => {
      if (!session.isHost) {
        if (typeof ack === 'function') ack({ error: 'Only the host can remove people' });
        return;
      }
      const targetId = payload?.socketId;
      const target = sessions.get(targetId);
      if (!target || target.code !== session.code) {
        if (typeof ack === 'function') ack({ error: 'That person is no longer in the meeting' });
        return;
      }
      if (target.isHost) {
        if (typeof ack === 'function') ack({ error: 'The host cannot remove themselves' });
        return;
      }
      if (target.role === 'guest') revokeAdmission(session.code, target.name);
      io.to(targetId).emit('host:remove', { reason: 'The host removed you from the meeting' });
      const targetSocket = io.sockets.sockets.get(targetId);
      if (targetSocket) {
        targetSocket.leave(session.code);
        targetSocket.disconnect(true);
      }
      sessions.delete(targetId);
      broadcastPeers(session.code);
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('meeting:end', async (_payload, ack) => {
      if (!session.isHost) {
        if (typeof ack === 'function') ack({ error: 'Only the host can end the meeting' });
        return;
      }
      await Meeting.updateOne({ _id: session.meetingId }, { status: 'ended', endedAt: new Date() });
      await Participant.updateMany({ meetingId: session.meetingId, leftAt: null }, { leftAt: new Date() });
      io.to(session.code).emit('meeting:ended', { by: session.name });
      clearMeeting(session.code);
      if (typeof ack === 'function') ack({ ok: true });
    });

    // ---- WebRTC signaling (mesh) ----
    socket.on('signal', (payload) => {
      const parsed = signalSchema.safeParse(payload);
      if (!parsed.success) return;
      const { to, data } = parsed.data;
      const target = sessions.get(to);
      if (!target || target.code !== session.code) return; // same-room check
      io.to(to).emit('signal', { from: socket.id, data });
    });

    socket.on('disconnect', () => {
      const { code } = session;
      removePending(code, socket.id);
      sessions.delete(socket.id);
      socket.to(code).emit('room:peer-left', { socketId: socket.id });
      broadcastPeers(code);
      const hostSockets = roomSockets(code).filter((id) => sessions.get(id)?.isHost);
      for (const id of hostSockets) io.to(id).emit('lobby:list', listPending(code));
    });
  });

  return io;
}

export function createSocketServer(httpServer, opts) {
  const io = new Server(httpServer, {
    cors: { origin: opts?.origin || true, credentials: true },
  });
  return attachSockets(io);
}
