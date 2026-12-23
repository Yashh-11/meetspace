const BASE = import.meta.env.VITE_API_URL || '';

async function request(path, { method = 'GET', body, signal } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),

  createMeeting: (payload) => request('/api/meetings', { method: 'POST', body: payload }),
  listMeetings: () => request('/api/meetings'),
  getMeeting: (code) => request(`/api/meetings/${code}`),
  getToken: (code, payload = {}) => request(`/api/meetings/${code}/token`, { method: 'POST', body: payload }),
  getLobbyToken: (code, payload) => request(`/api/meetings/${code}/lobby-token`, { method: 'POST', body: payload }),
  endMeeting: (code) => request(`/api/meetings/${code}/end`, { method: 'PATCH' }),
  getMessages: (code) => request(`/api/meetings/${code}/messages`),
};
