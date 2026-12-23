import { Link } from 'react-router-dom';
import AppHeader from '../components/AppHeader.jsx';
import { useAuthStore } from '../store/authStore.js';

const features = [
  {
    title: 'Instant meetings',
    body: 'Create a room in one click and share a short code. No downloads, no installs.',
    icon: 'M13 2 4 14h6l-1 8 9-12h-6l1-8Z',
  },
  {
    title: 'Video that just works',
    body: 'Peer-to-peer WebRTC with a pre-join preview so you check your camera and mic first.',
    icon: 'M3 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm15 3 3-2v8l-3-2v-4Z',
  },
  {
    title: 'Chat and screen share',
    body: 'Messages arrive live and stay in the meeting history. Share your screen with one tap.',
    icon: 'M4 5h16v11H4V5Zm4 14h8M12 16v3',
  },
  {
    title: 'A waiting room you control',
    body: 'Guests join with just a name. You admit or deny them, and you can remove anyone.',
    icon: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z',
  },
];

export default function Landing() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <AppHeader />

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(63,94,251,.18),transparent)]" />
          <div className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
            <div className="mx-auto max-w-3xl text-center">
              <span className="badge bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
                Browser-based video meetings
              </span>
              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl dark:text-white">
                Meet your team in seconds,
                <span className="block bg-gradient-to-r from-brand-600 to-violet-600 bg-clip-text text-transparent">
                  right from the browser
                </span>
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600 dark:text-slate-300">
                MeetSpace gives you video, audio, chat and screen sharing in one link. Create a
                meeting, send the code, and start talking — nothing to install.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link to={user ? '/dashboard' : '/register'} className="btn-primary w-full px-6 py-3 text-base sm:w-auto">
                  {user ? 'Go to your dashboard' : 'Get started — it’s free'}
                </Link>
                <Link to="/login" className="btn-ghost w-full px-6 py-3 text-base sm:w-auto">
                  I already have an account
                </Link>
              </div>
            </div>

            <div className="mx-auto mt-14 max-w-4xl">
              <div className="card overflow-hidden p-2">
                <div className="grid gap-2 sm:grid-cols-3">
                  {['Priya · Host', 'Rahul', 'Mr. Shah'].map((name, i) => (
                    <div
                      key={name}
                      className="relative flex aspect-video items-end rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 p-3"
                    >
                      <span className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-lg font-bold text-white">
                        {name[0]}
                      </span>
                      <span className="rounded-md bg-black/50 px-2 py-0.5 text-xs font-medium text-white">
                        {name}
                      </span>
                      {i === 0 && (
                        <span className="absolute right-3 top-3 h-2.5 w-2.5 rounded-full bg-emerald-400" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="card p-5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d={f.icon} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-8 dark:border-slate-800">
        <div className="mx-auto max-w-6xl px-4 text-center text-sm text-slate-500 sm:px-6 dark:text-slate-400">
          MeetSpace — an internship project. Video runs peer-to-peer over WebRTC.
        </div>
      </footer>
    </div>
  );
}
