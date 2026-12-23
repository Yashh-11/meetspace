import jwt from 'jsonwebtoken';
import { Meeting } from '../models/Meeting.js';
import { Participant } from '../models/Participant.js';
import { Message } from '../models/Message.js';
import { env } from '../config/env.js';
import { generateMeetingCode, isValidMeetingCode, normalizeCode } from '../utils/code.js';
import { createMeetingSchema, guestTokenSchema, formatZodError } from '../utils/validators.js';
import { isAdmitted } from '../sockets/lobbyStore.js';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

async function uniqueCode() {
  for (let i = 0; i < 10; i += 1) {
    const code = generateMeetingCode();
    const exists = await Meeting.exists({ code });
    if (!exists) return code;
  }
  throw new Error('Could not allocate a meeting code');
}

export async function createMeeting(req, res) {
  const parsed = createMeetingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: formatZodError(parsed.error) });

  const { title, scheduledAt, waitingRoom } = parsed.data;
  const code = await uniqueCode();
  const meeting = await Meeting.create({
    code,
    title,
    hostId: req.user.id,
    status: 'scheduled',
    scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
    waitingRoom: Boolean(waitingRoom),
  });

  return res.status(201).json({ meeting: serializeMeeting(meeting, req.user.id) });
}

export async function listMeetings(req, res) {
  const meetings = await Meeting.find({ hostId: req.user.id }).sort({ createdAt: -1 }).lean();
  const now = Date.now();
  const upcoming = [];
  const past = [];
  for (const m of meetings) {
    const item = serializeMeeting(m, req.user.id);
    if (m.status === 'ended' || (m.scheduledAt && new Date(m.scheduledAt).getTime() < now && m.status !== 'live')) {
      past.push(item);
    } else {
      upcoming.push(item);
    }
  }
  return res.json({ upcoming, past });
}

export async function getMeeting(req, res) {
  const code = normalizeCode(req.params.code);
  if (!isValidMeetingCode(code)) return res.status(400).json({ error: 'Invalid meeting code' });

  const meeting = await Meeting.findOne({ code }).lean();
  if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

  const isHost = req.user && String(meeting.hostId) === req.user.id;
  // Public view is deliberately limited: no host id, no participant list.
  return res.json({
    meeting: {
      code: meeting.code,
      title: meeting.title,
      status: meeting.status,
      scheduledAt: meeting.scheduledAt,
      waitingRoom: meeting.waitingRoom,
      isHost: Boolean(isHost),
      hostName: isHost ? req.user.name : undefined,
    },
  });
}

export async function issueToken(req, res) {
  const code = normalizeCode(req.params.code);
  if (!isValidMeetingCode(code)) return res.status(400).json({ error: 'Invalid meeting code' });

  const meeting = await Meeting.findOne({ code });
  if (!meeting) return res.status(404).json({ error: 'Meeting not found' });
  if (meeting.status === 'ended') return res.status(410).json({ error: 'This meeting has ended' });

  let identity;
  let displayName;
  let role;

  if (req.user) {
    identity = req.user.id;
    displayName = req.user.name;
    role = String(meeting.hostId) === req.user.id ? 'host' : 'participant';
  } else {
    const parsed = guestTokenSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: formatZodError(parsed.error) });
    const guestName = parsed.data.guestName;
    if (meeting.waitingRoom && !isAdmitted(code, guestName)) {
      return res.status(403).json({ error: 'Waiting for the host to admit you', waiting: true });
    }
    identity = `guest:${guestName.toLowerCase()}`;
    displayName = guestName;
    role = 'guest';
  }

  if (meeting.status === 'scheduled') {
    meeting.status = 'live';
    await meeting.save();
  }

  await Participant.create({
    meetingId: meeting._id,
    userId: req.user ? req.user.id : null,
    guestName: req.user ? null : displayName,
    role,
  });

  const token = jwt.sign(
    { sub: identity, name: displayName, role, meetingCode: code, kind: 'media' },
    env.jwtSecret,
    { expiresIn: '10m' }
  );

  return res.json({
    mode: 'mesh',
    token,
    url: null,
    iceServers: ICE_SERVERS,
    identity,
    displayName,
    role,
    meeting: { code: meeting.code, title: meeting.title, waitingRoom: meeting.waitingRoom },
  });
}

/**
 * A guest waiting in the lobby needs a socket to ask for admission, but must
 * not be able to join the room or receive media. This token only unlocks the
 * lobby events.
 */
export async function issueLobbyToken(req, res) {
  const code = normalizeCode(req.params.code);
  if (!isValidMeetingCode(code)) return res.status(400).json({ error: 'Invalid meeting code' });

  const meeting = await Meeting.findOne({ code }).lean();
  if (!meeting) return res.status(404).json({ error: 'Meeting not found' });
  if (meeting.status === 'ended') return res.status(410).json({ error: 'This meeting has ended' });

  const parsed = guestTokenSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: formatZodError(parsed.error) });
  const guestName = parsed.data.guestName;

  const token = jwt.sign(
    { sub: `guest:${guestName.toLowerCase()}`, name: guestName, role: 'guest', meetingCode: code, kind: 'lobby' },
    env.jwtSecret,
    { expiresIn: '10m' }
  );

  return res.json({ token, guestName, waitingRoom: meeting.waitingRoom });
}

export async function endMeeting(req, res) {
  const code = normalizeCode(req.params.code);
  const meeting = await Meeting.findOne({ code });
  if (!meeting) return res.status(404).json({ error: 'Meeting not found' });
  if (String(meeting.hostId) !== req.user.id) return res.status(403).json({ error: 'Only the host can end this meeting' });

  meeting.status = 'ended';
  meeting.endedAt = new Date();
  await meeting.save();
  await Participant.updateMany({ meetingId: meeting._id, leftAt: null }, { leftAt: new Date() });

  return res.json({ meeting: serializeMeeting(meeting, req.user.id) });
}

export async function getMessages(req, res) {
  const code = normalizeCode(req.params.code);
  const meeting = await Meeting.findOne({ code }).lean();
  if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

  const isHost = req.user && String(meeting.hostId) === req.user.id;
  const isParticipant = req.user
    ? await Participant.exists({ meetingId: meeting._id, userId: req.user.id })
    : false;
  if (!isHost && !isParticipant) return res.status(403).json({ error: 'You are not a participant in this meeting' });

  const messages = await Message.find({ meetingId: meeting._id }).sort({ createdAt: 1 }).limit(500).lean();
  return res.json({ messages });
}

export function serializeMeeting(m, userId) {
  return {
    id: String(m._id),
    code: m.code,
    title: m.title,
    status: m.status,
    scheduledAt: m.scheduledAt,
    waitingRoom: m.waitingRoom,
    endedAt: m.endedAt,
    createdAt: m.createdAt,
    isHost: userId ? String(m.hostId) === String(userId) : false,
  };
}
