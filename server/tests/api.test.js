import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';

import { app } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Meeting } from '../src/models/Meeting.js';
import { Message } from '../src/models/Message.js';
import { Participant } from '../src/models/Participant.js';

const agent = () => request.agent(app);

async function signup(name, email, password = 'password123') {
  const a = agent();
  const res = await a.post('/api/auth/register').send({ name, email, password });
  return { agent: a, res };
}

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Meeting.deleteMany({}),
    Message.deleteMany({}),
    Participant.deleteMany({}),
  ]);
});

describe('health', () => {
  it('reports ok when the database is connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('connected');
  });
});

describe('auth', () => {
  it('registers a user, hashes the password and sets a session cookie', async () => {
    const { agent: a, res } = await signup('Priya', 'priya@example.com');
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('priya@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();

    const stored = await User.findOne({ email: 'priya@example.com' }).lean();
    expect(stored.passwordHash).not.toBe('password123');
    expect(stored.passwordHash.startsWith('$2')).toBe(true);

    const me = await a.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.name).toBe('Priya');
  });

  it('rejects a duplicate email with 409', async () => {
    await signup('Priya', 'priya@example.com');
    const { res } = await signup('Someone Else', 'priya@example.com');
    expect(res.status).toBe(409);
  });

  it('validates the signup payload', async () => {
    const bad = await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: '123' });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBeTruthy();
  });

  it('rejects a wrong password and accepts the right one', async () => {
    await signup('Priya', 'priya@example.com', 'password123');
    const wrong = await request(app).post('/api/auth/login').send({ email: 'priya@example.com', password: 'wrongpass' });
    expect(wrong.status).toBe(401);

    const a = agent();
    const ok = await a.post('/api/auth/login').send({ email: 'priya@example.com', password: 'password123' });
    expect(ok.status).toBe(200);
    expect(ok.body.user.name).toBe('Priya');
    const me = await a.get('/api/auth/me');
    expect(me.status).toBe(200);
  });

  it('logout clears the session', async () => {
    const { agent: a } = await signup('Priya', 'priya@example.com');
    const out = await a.post('/api/auth/logout');
    expect(out.status).toBe(200);
    const me = await a.get('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('requires a session for /me', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});

describe('meetings', () => {
  it('creates an instant meeting with a unique code', async () => {
    const { agent: a } = await signup('Priya', 'priya@example.com');
    const res = await a.post('/api/meetings').send({ title: 'Standup' });
    expect(res.status).toBe(201);
    expect(res.body.meeting.code).toMatch(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
    expect(res.body.meeting.status).toBe('scheduled');
    expect(res.body.meeting.isHost).toBe(true);
  });

  it('creates two meetings with different codes', async () => {
    const { agent: a } = await signup('Priya', 'priya@example.com');
    const one = await a.post('/api/meetings').send({ title: 'One' });
    const two = await a.post('/api/meetings').send({ title: 'Two' });
    expect(one.body.meeting.code).not.toBe(two.body.meeting.code);
  });

  it('schedules a meeting and lists it as upcoming', async () => {
    const { agent: a } = await signup('Priya', 'priya@example.com');
    const when = new Date(Date.now() + 3600 * 1000).toISOString();
    const res = await a.post('/api/meetings').send({ title: 'Project Demo', scheduledAt: when, waitingRoom: true });
    expect(res.status).toBe(201);
    expect(res.body.meeting.waitingRoom).toBe(true);

    const list = await a.get('/api/meetings');
    expect(list.status).toBe(200);
    expect(list.body.upcoming).toHaveLength(1);
    expect(list.body.past).toHaveLength(0);
  });

  it('requires auth to create or list meetings', async () => {
    expect((await request(app).post('/api/meetings').send({ title: 'x' })).status).toBe(401);
    expect((await request(app).get('/api/meetings')).status).toBe(401);
  });

  it('returns limited public fields for a meeting code', async () => {
    const { agent: a } = await signup('Priya', 'priya@example.com');
    const created = await a.post('/api/meetings').send({ title: 'Standup' });
    const code = created.body.meeting.code;

    const pub = await request(app).get(`/api/meetings/${code}`);
    expect(pub.status).toBe(200);
    expect(pub.body.meeting.title).toBe('Standup');
    expect(pub.body.meeting.hostId).toBeUndefined();
    expect(pub.body.meeting.isHost).toBe(false);

    const asHost = await a.get(`/api/meetings/${code}`);
    expect(asHost.body.meeting.isHost).toBe(true);
  });

  it('404s an unknown code and 400s a malformed one', async () => {
    expect((await request(app).get('/api/meetings/abc-defg-hij')).status).toBe(404);
    expect((await request(app).get('/api/meetings/not-a-code')).status).toBe(400);
  });

  it('issues a media token to a signed-in user and marks the meeting live', async () => {
    const { agent: a } = await signup('Priya', 'priya@example.com');
    const created = await a.post('/api/meetings').send({ title: 'Standup' });
    const code = created.body.meeting.code;

    const res = await a.post(`/api/meetings/${code}/token`).send({});
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.role).toBe('host');
    expect(res.body.iceServers.length).toBeGreaterThan(0);

    const meeting = await Meeting.findOne({ code }).lean();
    expect(meeting.status).toBe('live');
    expect(await Participant.countDocuments({ meetingId: meeting._id })).toBe(1);
  });

  it('gives a non-host signed-in user the participant role', async () => {
    const { agent: host } = await signup('Priya', 'priya@example.com');
    const { agent: rahul } = await signup('Rahul', 'rahul@example.com');
    const created = await host.post('/api/meetings').send({ title: 'Standup' });
    const code = created.body.meeting.code;

    const res = await rahul.post(`/api/meetings/${code}/token`).send({});
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('participant');
  });

  it('blocks a guest in a waiting room until admitted', async () => {
    const { agent: host } = await signup('Priya', 'priya@example.com');
    const created = await host.post('/api/meetings').send({ title: 'Demo', waitingRoom: true });
    const code = created.body.meeting.code;

    const blocked = await request(app).post(`/api/meetings/${code}/token`).send({ guestName: 'Mr. Shah' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.waiting).toBe(true);

    const noName = await request(app).post(`/api/meetings/${code}/token`).send({});
    expect(noName.status).toBe(400);
  });

  it('lets a guest into a meeting without a waiting room', async () => {
    const { agent: host } = await signup('Priya', 'priya@example.com');
    const created = await host.post('/api/meetings').send({ title: 'Open call' });
    const code = created.body.meeting.code;

    const res = await request(app).post(`/api/meetings/${code}/token`).send({ guestName: 'Mr. Shah' });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('guest');
    expect(res.body.displayName).toBe('Mr. Shah');
  });

  it('only the host can end a meeting', async () => {
    const { agent: host } = await signup('Priya', 'priya@example.com');
    const { agent: rahul } = await signup('Rahul', 'rahul@example.com');
    const created = await host.post('/api/meetings').send({ title: 'Standup' });
    const code = created.body.meeting.code;

    expect((await rahul.patch(`/api/meetings/${code}/end`)).status).toBe(403);
    const ended = await host.patch(`/api/meetings/${code}/end`);
    expect(ended.status).toBe(200);
    expect(ended.body.meeting.status).toBe('ended');

    const token = await host.post(`/api/meetings/${code}/token`).send({});
    expect(token.status).toBe(410);
  });

  it('moves an ended meeting into past history', async () => {
    const { agent: host } = await signup('Priya', 'priya@example.com');
    const created = await host.post('/api/meetings').send({ title: 'Standup' });
    await host.patch(`/api/meetings/${created.body.meeting.code}/end`);
    const list = await host.get('/api/meetings');
    expect(list.body.past).toHaveLength(1);
    expect(list.body.upcoming).toHaveLength(0);
  });

  it('returns chat history only to participants', async () => {
    const { agent: host } = await signup('Priya', 'priya@example.com');
    const { agent: rahul } = await signup('Rahul', 'rahul@example.com');
    const { agent: stranger } = await signup('Stranger', 'stranger@example.com');
    const created = await host.post('/api/meetings').send({ title: 'Standup' });
    const code = created.body.meeting.code;
    await host.post(`/api/meetings/${code}/token`).send({});
    await rahul.post(`/api/meetings/${code}/token`).send({});

    const meeting = await Meeting.findOne({ code }).lean();
    await Message.create({ meetingId: meeting._id, senderName: 'Priya', text: 'Hello team' });

    const ok = await rahul.get(`/api/meetings/${code}/messages`);
    expect(ok.status).toBe(200);
    expect(ok.body.messages).toHaveLength(1);
    expect(ok.body.messages[0].text).toBe('Hello team');

    const denied = await stranger.get(`/api/meetings/${code}/messages`);
    expect(denied.status).toBe(403);
  });

  it('returns 404 for an unknown API route', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
  });
});
