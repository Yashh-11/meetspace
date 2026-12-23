import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { api } from '../lib/api.js';
import { useAuthStore } from '../store/authStore.js';

export default function MeetingEnded() {
  const { code } = useParams();
  const user = useAuthStore((s) => s.user);
  const [meeting, setMeeting] = useState(null);
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getMeeting(code);
        if (!cancelled) setMeeting(res.meeting);
        if (user) {
          try {
            const chat = await api.getMessages(code);
            if (!cancelled) setMessages(chat.messages);
          } catch {
            /* chat history is only for participants */
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, user]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Logo to={user ? '/dashboard' : '/'} />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="card p-6 sm:p-8">
          <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">Meeting ended</span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {meeting?.title || 'This meeting has ended'}
          </h1>
          <p className="mt-1 font-mono text-sm text-slate-500 dark:text-slate-400">{code}</p>
          {error && <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link to={user ? '/dashboard' : '/'} className="btn-primary">
              {user ? 'Back to dashboard' : 'Back to home'}
            </Link>
            {user && (
              <Link to="/dashboard" className="btn-ghost">
                Start a new meeting
              </Link>
            )}
          </div>
        </div>

        {messages.length > 0 && (
          <section className="card mt-6 p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Chat history</h2>
            <ul className="mt-4 space-y-3">
              {messages.map((m) => (
                <li key={m._id || `${m.createdAt}-${m.text}`} className="rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {m.senderName} · {new Date(m.createdAt).toLocaleString()}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800 dark:text-slate-200">{m.text}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
