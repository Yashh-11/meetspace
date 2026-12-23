export default function PeoplePanel({ peers, self, lobby, isHost, onAdmit, onDeny, onRemove, onClose }) {
  return (
    <aside className="flex w-full shrink-0 flex-col border-l border-white/10 bg-slate-900 sm:w-80 lg:w-96">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <h2 className="text-sm font-semibold">People ({peers.length + 1})</h2>
        <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close people panel">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {isHost && lobby.length > 0 && (
          <section className="mb-5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-300">
              Waiting to join ({lobby.length})
            </h3>
            <ul className="space-y-2">
              {lobby.map((entry) => (
                <li key={entry.socketId} className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 px-3 py-2.5">
                  <span className="min-w-0 truncate text-sm">{entry.guestName}</span>
                  <span className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => onAdmit(entry.socketId)} className="btn bg-emerald-600 px-2.5 py-1.5 text-xs text-white hover:bg-emerald-700">
                      Admit
                    </button>
                    <button type="button" onClick={() => onDeny(entry.socketId)} className="btn bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20">
                      Deny
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">In the meeting</h3>
        <ul className="space-y-1.5">
          <li className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5">
            <span className="flex min-w-0 items-center gap-2 text-sm">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-500/20 text-xs font-bold text-brand-200">
                {(self.name || '?')[0]?.toUpperCase()}
              </span>
              <span className="truncate">{self.name} (you)</span>
            </span>
            {self.isHost && <span className="badge bg-brand-500/20 text-brand-200">Host</span>}
          </li>
          {peers.map((p) => (
            <li key={p.socketId} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 hover:bg-white/5">
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold">
                  {(p.name || '?')[0]?.toUpperCase()}
                </span>
                <span className="truncate">{p.name}</span>
                {p.handRaised && <span title="Hand raised">✋</span>}
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {p.isHost && <span className="badge bg-brand-500/20 text-brand-200">Host</span>}
                {isHost && !p.isHost && (
                  <button
                    type="button"
                    onClick={() => onRemove(p.socketId)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/15"
                  >
                    Remove
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
