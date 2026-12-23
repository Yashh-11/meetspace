import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppHeader from '../components/AppHeader.jsx';
import { api } from '../lib/api.js';
import { useAuthStore } from '../store/authStore.js';

function formatWhen(value) {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function statusBadge(status) {
  const map = {
    live: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    scheduled: 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300',
    ended: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  };
  return map[status] || map.ended;
}

function MeetingRow({ meeting, onCopy }) {
  return (
    <li className="flex flex-col gap-3 border-b border-slate-100 py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-semibold text-slate-900 dark:text-white">{meeting.title}</p>
          <span className={`badge ${statusBadge(meeting.status)}`}>{meeting.status}</span>
        </div>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          <span className="font-mono">{meeting.code}</span> · {formatWhen(meeting.scheduledAt || meeting.createdAt)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" onClick={() => onCopy(meeting.code)} className="btn-ghost px-3 py-2 text-sm">
          Copy link
        </button>
        {meeting.status === 'ended' ? (
          <Link to={`/m/${meeting.code}/ended`} className="btn-ghost px-3 py-2 text-sm">
            Details
          </Link>
        ) : (
          <Link to={`/m/${meeting.code}`} className="btn-primary px-3 py-2 text-sm">
            {meeting.status === 'live' ? 'Rejoin' : 'Start'}
          </Link>
        )}
      </div>
    </li>
  );
}

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [data, setData] = useState({ upcoming: [], past: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: '', scheduledAt: '', waitingRoom: false });

  async function load() {
    setLoading(true);
    try {
      const res = await api.listMeetings();
      setData(res);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  async function copyLink(code) {
    const url = `${window.location.origin}/m/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast('Link copied to clipboard');
    } catch {
      setToast(`Copy this link: ${url}`);
    }
  }

  async function createMeeting(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const payload = { title: form.title.trim() || `${user.name.split(' ')[0]}'s meeting` };
      if (form.scheduledAt) payload.scheduledAt = new Date(form.scheduledAt).toISOString();
      payload.waitingRoom = form.waitingRoom;
      const { meeting } = await api.createMeeting(payload);
      navigate(`/m/${meeting.code}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  function joinByCode(e) {
    e.preventDefault();
    const code = joinCode.trim().toLowerCase();
    if (!code) return;
    navigate(`/m/${code}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Hi {user.name.split(' ')[0]} 👋
          </h1>
          <p className="text-slate-600 dark:text-slate-400">Start a meeting, join with a code, or pick up where you left off.</p>
        </div>

        {toast && (
          <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            {toast}
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <form onSubmit={createMeeting} className="card p-5 lg:col-span-2">
            <h2 className="font-semibold text-slate-900 dark:text-white">New meeting</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Leave the time empty for an instant meeting.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="title" className="label">Meeting title</label>
                <input
                  id="title"
                  className="input"
                  placeholder="Project Demo"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="scheduledAt" className="label">Schedule for (optional)</label>
                <input
                  id="scheduledAt"
                  type="datetime-local"
                  className="input"
                  value={form.scheduledAt}
                  onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                />
              </div>
              <label className="flex items-end gap-2.5 pb-2.5 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-slate-600 dark:bg-slate-900"
                  checked={form.waitingRoom}
                  onChange={(e) => setForm({ ...form, waitingRoom: e.target.checked })}
                />
                Waiting room for guests
              </label>
            </div>
            <button type="submit" className="btn-primary mt-4 w-full sm:w-auto" disabled={creating}>
              {creating ? 'Creating…' : 'Create meeting'}
            </button>
          </form>

          <form onSubmit={joinByCode} className="card p-5">
            <h2 className="font-semibold text-slate-900 dark:text-white">Join a meeting</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Enter the code someone shared with you.</p>
            <label htmlFor="joinCode" className="label mt-4">Meeting code</label>
            <input
              id="joinCode"
              className="input font-mono"
              placeholder="abc-defg-hij"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
            />
            <button type="submit" className="btn-ghost mt-4 w-full">Join</button>
          </form>
        </div>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Upcoming</h2>
          <div className="card mt-3 px-5">
            {loading ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">Loading your meetings…</p>
            ) : data.upcoming.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                Nothing scheduled. Create a meeting above to get started.
              </p>
            ) : (
              <ul>
                {data.upcoming.map((m) => (
                  <MeetingRow key={m.id} meeting={m} onCopy={copyLink} />
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Past meetings</h2>
          <div className="card mt-3 px-5">
            {loading ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">Loading your history…</p>
            ) : data.past.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">Your finished meetings will appear here.</p>
            ) : (
              <ul>
                {data.past.map((m) => (
                  <MeetingRow key={m.id} meeting={m} onCopy={copyLink} />
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
