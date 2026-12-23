import { useEffect, useRef } from 'react';

export default function VideoTile({ name, stream, muted, mirror, media, handRaised, isHost }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  const videoOff = media && media.video === false;

  return (
    <div className={`video-tile ${mirror ? 'mirror' : ''}`}>
      {stream && !videoOff ? (
        <video ref={videoRef} autoPlay playsInline muted={muted} />
      ) : (
        <div className="grid h-full w-full place-items-center bg-gradient-to-br from-slate-800 to-slate-900">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-white/10 text-2xl font-bold text-white">
            {(name || '?')[0]?.toUpperCase()}
          </span>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-2.5">
        <span className="flex min-w-0 items-center gap-1.5 rounded-md bg-black/50 px-2 py-1 text-xs font-medium text-white">
          {media && media.audio === false && (
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-rose-400" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 3l18 18M9 9v3a3 3 0 0 0 5 2M15 9V6a3 3 0 0 0-5.5-1.5" strokeLinecap="round" />
            </svg>
          )}
          <span className="truncate">{name}</span>
          {isHost && <span className="ml-1 rounded bg-brand-500/80 px-1.5 text-[10px] uppercase">Host</span>}
        </span>
        {handRaised && <span className="text-lg" title="Hand raised">✋</span>}
      </div>
    </div>
  );
}
