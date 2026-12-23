import { Link } from 'react-router-dom';

export default function Logo({ to = '/', compact = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="MeetSpace home">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-soft">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <rect x="2.5" y="6" width="12" height="12" rx="3" fill="currentColor" opacity=".95" />
          <path d="M15.5 10.5 21 7.5v9l-5.5-3v-3Z" fill="currentColor" opacity=".8" />
        </svg>
      </span>
      {!compact && (
        <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
          Meet<span className="text-brand-600 dark:text-brand-400">Space</span>
        </span>
      )}
    </Link>
  );
}
