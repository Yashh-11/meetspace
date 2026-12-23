import { useState } from 'react';

const REACTIONS = ['👍', '👏', '❤️', '😂', '🎉', '🙌'];

function IconButton({ label, active, danger, onClick, children, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`relative grid h-11 w-11 place-items-center rounded-full transition sm:h-12 sm:w-12 ${
        danger
          ? 'bg-rose-600 text-white hover:bg-rose-700'
          : active
            ? 'bg-white text-slate-900 hover:bg-slate-200'
            : 'bg-white/10 text-white hover:bg-white/20'
      }`}
    >
      {children}
      {badge > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">
          {badge}
        </span>
      )}
    </button>
  );
}

export default function ControlBar({
  micOn,
  camOn,
  sharing,
  panel,
  unread,
  isHost,
  lobbyCount,
  onToggleMic,
  onToggleCam,
  onToggleShare,
  onTogglePanel,
  onReaction,
  onRaiseHand,
  onLeave,
  onEndAll,
}) {
  const [showReactions, setShowReactions] = useState(false);

  return (
    <div className="relative flex shrink-0 items-center justify-center gap-2 border-t border-white/10 bg-slate-950/90 px-3 py-3 sm:gap-3">
      {showReactions && (
        <div className="absolute bottom-full left-1/2 mb-3 flex -translate-x-1/2 gap-1 rounded-2xl border border-white/10 bg-slate-900 p-2 shadow-xl">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onReaction(emoji);
                setShowReactions(false);
              }}
              className="grid h-10 w-10 place-items-center rounded-xl text-xl hover:bg-white/10"
              aria-label={`React with ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <IconButton label={micOn ? 'Mute microphone' : 'Unmute microphone'} active={!micOn} onClick={onToggleMic}>
        {micOn ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M3 3l18 18M9 9v3a3 3 0 0 0 5 2M15 9V6a3 3 0 0 0-5.5-1.5M5 11a7 7 0 0 0 11 5.5M12 18v3" strokeLinecap="round" />
          </svg>
        )}
      </IconButton>

      <IconButton label={camOn ? 'Turn camera off' : 'Turn camera on'} active={!camOn} onClick={onToggleCam}>
        {camOn ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="6" width="12" height="12" rx="3" />
            <path d="M15 10.5 21 7.5v9l-6-3" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M3 3l18 18M15 10.5 21 7.5v9l-3-1.5M3 9a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v6" strokeLinecap="round" />
          </svg>
        )}
      </IconButton>

      <IconButton label={sharing ? 'Stop sharing' : 'Share screen'} active={sharing} onClick={onToggleShare}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4M12 12V8m0 0-2 2m2-2 2 2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </IconButton>

      <IconButton label="Reactions" onClick={() => setShowReactions((v) => !v)}>
        <span className="text-lg">😊</span>
      </IconButton>

      <IconButton label="Raise hand" onClick={onRaiseHand}>
        <span className="text-lg">✋</span>
      </IconButton>

      <IconButton label="Chat" active={panel === 'chat'} onClick={() => onTogglePanel('chat')} badge={unread}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 5h16v11H9l-5 4V5Z" strokeLinejoin="round" />
        </svg>
      </IconButton>

      <IconButton label="People" active={panel === 'people'} onClick={() => onTogglePanel('people')} badge={isHost ? lobbyCount : 0}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5.8M18 20a5.5 5.5 0 0 0-2-4.3" strokeLinecap="round" />
        </svg>
      </IconButton>

      <button type="button" onClick={onLeave} className="btn bg-white/10 px-4 py-2.5 text-sm text-white hover:bg-white/20">
        Leave
      </button>

      {isHost && (
        <button type="button" onClick={onEndAll} className="btn-danger px-4 py-2.5 text-sm">
          End for all
        </button>
      )}
    </div>
  );
}
