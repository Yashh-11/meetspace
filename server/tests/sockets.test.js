import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { app } from '../src/app.js';
import { createSocketServer } from '../src/sockets/index.js';
import { User } from '../src/models/User.js';
import { Meeting } from '../src/models/Meeting.js';
import { Message } from '../src/models/Message.js';
import { Participant } from '../src/models/Participant.js';

let server;
let io;
let port;
const clients = [];

function connect(token) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(`http://127.0.0.1:${port}`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    clients.push(socket);
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

function once(socket, event, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

async function setupMeeting({ waitingRoom = false } = {}) {
  const hostAgent = request.agent(app);
  await hostAgent.post('/api/auth/register').send({ name: 'Priya', email: 'priya@example.com', password: 'password123' });
  const created = await hostAgent.post('/api/meetings').send({ title: 'Standup', waitingRoom });
  const code = created.body.meeting.code;
  const hostToken = (await hostAgent.post(`/api/meetings/${code}/token`).send({})).body.token;
  return { hostAgent, code, hostToken };
}

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Meeting.deleteMany({}),
    Message.deleteMany({}),
    Participant.deleteMany({}),
  ]);
  server = http.createServer(app);
  io = createSocketServer(server, { origin: '*' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  await new Promise((resolve) => io.close(resolve));
  await new Promise((resolve) => server.close(resolve));
});

describe('socket auth', () => {
  it('rejects a connection without a token', async () => {
    await expect(connect(undefined)).rejects.toThrow();
  });

  it('rejects a token that is not a media token', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ name: 'Priya', email: 'priya@example.com', password: 'password123' });
    const created = await agent.post('/api/meetings').send({ title: 'Standup' });
    const code = created.body.meeting.code;
    const res = await agent.post(`/api/meetings/${code}/token`).send({});
    // A session cookie is not a socket token; use a bogus string.
    await expect(connect('not-a-real-token')).rejects.toThrow();
    expect(res.body.token).toBeTruthy();
  });
});

describe('room presence and signaling', () => {
  it('announces a newcomer to existing peers and returns the peer list', async () => {
    const { code, hostToken } = await setupMeeting();
    const host = await connect(hostToken);
    const joined = await emitAck(host, 'room:join', {});
    expect(joined.you.isHost).toBe(true);
    expect(joined.peers).toHaveLength(0);

    const guestAgent = request.agent(app);
    await guestAgent.post('/api/auth/register').send({ name: 'Rahul', email: 'rahul@example.com', password: 'password123' });
    const guestToken = (await guestAgent.post(`/api/meetings/${code}/token`).send({})).body.token;
    const guest = await connect(guestToken);

    const peerJoined = once(host, 'room:peer-joined');
    const guestJoined = await emitAck(guest, 'room:join', {});
    expect(guestJoined.peers).toHaveLength(1);
    expect(guestJoined.peers[0].name).toBe('Priya');

    const announcement = await peerJoined;
    expect(announcement.name).toBe('Rahul');
    expect(announcement.isHost).toBe(false);
  });

  it('relays a signal only between members of the same room', async () => {
    const { code, hostToken } = await setupMeeting();
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});

    const guestAgent = request.agent(app);
    await guestAgent.post('/api/auth/register').send({ name: 'Rahul', email: 'rahul@example.com', password: 'password123' });
    const guestToken = (await guestAgent.post(`/api/meetings/${code}/token`).send({})).body.token;
    const guest = await connect(guestToken);
    const joined = await emitAck(guest, 'room:join', {});

    const received = once(host, 'signal');
    guest.emit('signal', { to: joined.peers[0].socketId, data: { type: 'offer', sdp: 'v=0' } });
    const payload = await received;
    expect(payload.from).toBe(guest.id);
    expect(payload.data.type).toBe('offer');

    // A socket in another meeting must not be reachable.
    const otherAgent = request.agent(app);
    await otherAgent.post('/api/auth/register').send({ name: 'Other', email: 'other@example.com', password: 'password123' });
    const otherMeeting = await otherAgent.post('/api/meetings').send({ title: 'Other' });
    const otherToken = (await otherAgent.post(`/api/meetings/${otherMeeting.body.meeting.code}/token`).send({})).body.token;
    const other = await connect(otherToken);
    await emitAck(other, 'room:join', {});

    let leaked = false;
    other.on('signal', () => { leaked = true; });
    guest.emit('signal', { to: other.id, data: { type: 'offer' } });
    await new Promise((r) => setTimeout(r, 200));
    expect(leaked).toBe(false);
  });

  it('broadcasts media state and hand raises', async () => {
    const { code, hostToken } = await setupMeeting();
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});

    const guestAgent = request.agent(app);
    await guestAgent.post('/api/auth/register').send({ name: 'Rahul', email: 'rahul@example.com', password: 'password123' });
    const guestToken = (await guestAgent.post(`/api/meetings/${code}/token`).send({})).body.token;
    const guest = await connect(guestToken);
    await emitAck(guest, 'room:join', {});

    const media = once(host, 'room:media');
    guest.emit('media:state', { audio: false, video: true });
    expect((await media).media.audio).toBe(false);

    const hand = once(host, 'room:hand');
    guest.emit('hand:raise', { raised: true });
    expect((await hand).raised).toBe(true);
  });
});

describe('chat', () => {
  it('saves a message and broadcasts it to the room', async () => {
    const { code, hostToken } = await setupMeeting();
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});

    const guestAgent = request.agent(app);
    await guestAgent.post('/api/auth/register').send({ name: 'Rahul', email: 'rahul@example.com', password: 'password123' });
    const guestToken = (await guestAgent.post(`/api/meetings/${code}/token`).send({})).body.token;
    const guest = await connect(guestToken);
    await emitAck(guest, 'room:join', {});

    const incoming = once(host, 'chat:new');
    const ack = await emitAck(guest, 'chat:send', { text: 'Hello team' });
    expect(ack.ok).toBe(true);

    const msg = await incoming;
    expect(msg.text).toBe('Hello team');
    expect(msg.senderName).toBe('Rahul');

    const stored = await Message.find({}).lean();
    expect(stored).toHaveLength(1);
    expect(stored[0].text).toBe('Hello team');
  });

  it('rejects an empty message', async () => {
    const { hostToken } = await setupMeeting();
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});
    const ack = await emitAck(host, 'chat:send', { text: '   ' });
    expect(ack.error).toBeTruthy();
    expect(await Message.countDocuments({})).toBe(0);
  });
});

describe('waiting room and host controls', () => {
  it('lets the host admit a guest, who can then get a token', async () => {
    const { code, hostToken } = await setupMeeting({ waitingRoom: true });
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});

    const lobbyRes = await request(app).post(`/api/meetings/${code}/lobby-token`).send({ guestName: 'Mr. Shah' });
    expect(lobbyRes.status).toBe(200);
    const lobbySocket = await connect(lobbyRes.body.token);

    // A lobby socket cannot join the room.
    const blockedJoin = await emitAck(lobbySocket, 'room:join', {});
    expect(blockedJoin.error).toBeTruthy();

    const req = once(host, 'lobby:request');
    const requestAck = await emitAck(lobbySocket, 'lobby:request', { guestName: 'Mr. Shah' });
    expect(requestAck.ok).toBe(true);
    const pending = await req;
    expect(pending.guestName).toBe('Mr. Shah');

    const admitted = once(lobbySocket, 'lobby:admitted');
    const admitAck = await emitAck(host, 'lobby:admit', { socketId: pending.socketId });
    expect(admitAck.ok).toBe(true);
    expect((await admitted).guestName).toBe('Mr. Shah');

    const tokenRes = await request(app).post(`/api/meetings/${code}/token`).send({ guestName: 'Mr. Shah' });
    expect(tokenRes.status).toBe(200);
    expect(tokenRes.body.role).toBe('guest');
  });

  it('denies a lobby request', async () => {
    const { code, hostToken } = await setupMeeting({ waitingRoom: true });
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});

    const lobbyRes = await request(app).post(`/api/meetings/${code}/lobby-token`).send({ guestName: 'Unknown' });
    const lobbySocket = await connect(lobbyRes.body.token);

    const req = once(host, 'lobby:request');
    await emitAck(lobbySocket, 'lobby:request', { guestName: 'Unknown' });
    const pending = await req;

    const denied = once(lobbySocket, 'lobby:denied');
    await emitAck(host, 'lobby:deny', { socketId: pending.socketId });
    expect((await denied).guestName).toBe('Unknown');

    const tokenRes = await request(app).post(`/api/meetings/${code}/token`).send({ guestName: 'Unknown' });
    expect(tokenRes.status).toBe(403);
  });

  it('refuses host actions from a non-host', async () => {
    const { code, hostToken } = await setupMeeting();
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});

    const guestAgent = request.agent(app);
    await guestAgent.post('/api/auth/register').send({ name: 'Rahul', email: 'rahul@example.com', password: 'password123' });
    const guestToken = (await guestAgent.post(`/api/meetings/${code}/token`).send({})).body.token;
    const guest = await connect(guestToken);
    await emitAck(guest, 'room:join', {});

    const removeAck = await emitAck(guest, 'host:remove', { socketId: host.id });
    expect(removeAck.error).toMatch(/host/i);
    const endAck = await emitAck(guest, 'meeting:end', {});
    expect(endAck.error).toMatch(/host/i);
  });

  it('removes a participant and disconnects them', async () => {
    const { code, hostToken } = await setupMeeting();
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});

    const guestAgent = request.agent(app);
    await guestAgent.post('/api/auth/register').send({ name: 'Rahul', email: 'rahul@example.com', password: 'password123' });
    const guestToken = (await guestAgent.post(`/api/meetings/${code}/token`).send({})).body.token;
    const guest = await connect(guestToken);
    await emitAck(guest, 'room:join', {});

    const removed = once(guest, 'host:remove');
    const ack = await emitAck(host, 'host:remove', { socketId: guest.id });
    expect(ack.ok).toBe(true);
    expect((await removed).reason).toBeTruthy();
    await new Promise((r) => setTimeout(r, 200));
    expect(guest.connected).toBe(false);
  });

  it('ends the meeting for everyone and blocks new tokens', async () => {
    const { hostAgent, code, hostToken } = await setupMeeting();
    const host = await connect(hostToken);
    await emitAck(host, 'room:join', {});

    const guestAgent = request.agent(app);
    await guestAgent.post('/api/auth/register').send({ name: 'Rahul', email: 'rahul@example.com', password: 'password123' });
    const guestToken = (await guestAgent.post(`/api/meetings/${code}/token`).send({})).body.token;
    const guest = await connect(guestToken);
    await emitAck(guest, 'room:join', {});

    const ended = once(guest, 'meeting:ended');
    const ack = await emitAck(host, 'meeting:end', {});
    expect(ack.ok).toBe(true);
    expect((await ended).by).toBe('Priya');

    const meeting = await Meeting.findOne({ code }).lean();
    expect(meeting.status).toBe('ended');
    const tokenRes = await hostAgent.post(`/api/meetings/${code}/token`).send({});
    expect(tokenRes.status).toBe(410);
  });
});
