import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import Logo from '../components/Logo.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { api } from '../lib/api.js';
import { useAuthStore } from '../store/authStore.js';

const TOKEN_KEY = (code) => `meetspace:token:${code}`;

export default function PreJoin() {
  const { code } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [meeting, setMeeting] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);

  const [guestName, setGuestName] = useState('');
  const [devices, setDevices] = useState({ cameras: [], mics: [] });
  const [cameraId, setCameraId] = useState('');
  const [micId, setMicId] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [stream, setStream] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);

  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [lobbyState, setLobbyState] = useState('idle'); // idle | waiting | denied
  const videoRef = useRef(null);
  const lobbySocketRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getMeeting(code);
        if (cancelled) return;
        if (res.meeting.status === 'ended') {
          navigate(`/m/${code}/ended`, { replace: true });
          return;
        }
        setMeeting(res.meeting);
      } catch (err) {
        if (!cancelled) setLoadError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, navigate]);

  const startPreview = useCallback(async (cam, mic) => {
    setMediaError('');
    try {
      const constraints = {
        video: cam ? { deviceId: cam ? { exact: cam } : undefined } : false,
        audio: mic ? { deviceId: mic ? { exact: mic } : undefined } : false,
      };
      const s = await navigator.mediaDevices.getUserMedia(constraints);
      setStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return s;
      });
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        cameras: list.filter((d) => d.kind === 'videoinput'),
        mics: list.filter((d) => d.kind === 'audioinput'),
      });
    } catch (err) {
      setMediaError(
        err?.name === 'NotAllowedError'
          ? 'Camera or microphone permission was denied. You can still join and listen — allow access in your browser settings to turn video on.'
          : 'No camera or microphone was found. You can still join and listen.'
      );
      setStream(null);
    }
  }, []);

  useEffect(() => {
    if (!meeting) return;
    startPreview(cameraId, micId);
    
  }, [meeting]);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  useEffect(
    () => () => {
      stream?.getTracks().forEach((t) => t.stop());
      lobbySocketRef.current?.disconnect();
    },
    [stream]
  );

  async function waitForAdmission(lobbyToken) {
    return new Promise((resolve, reject) => {
      const socket = io({ auth: { token: lobbyToken }, transports: ['websocket'] });
      lobbySocketRef.current = socket;
      socket.on('connect', () => {
        socket.emit('lobby:request', { guestName: guestName.trim() }, (ack) => {
          if (ack?.error) reject(new Error(ack.error));
        });
      });
      socket.on('lobby:admitted', () => {
        socket.disconnect();
        resolve();
      });
      socket.on('lobby:denied', () => {
        socket.disconnect();
        reject(Object.assign(new Error('The host denied your request to join.'), { denied: true }));
      });
      socket.on('connect_error', (err) => reject(new Error(err.message || 'Could not reach the meeting')));
    });
  }

  async function join() {
    setJoinError('');
    if (!user && guestName.trim().length < 2) {
      setJoinError('Enter your name so the host knows who is joining.');
      return;
    }
    setJoining(true);
    try {
      if (!user && meeting.waitingRoom) {
        setLobbyState('waiting');
        const { token: lobbyToken } = await api.getLobbyToken(code, { guestName: guestName.trim() });
        await waitForAdmission(lobbyToken);
        setLobbyState('idle');
      }

      const payload = user ? {} : { guestName: guestName.trim() };
      const res = await api.getToken(code, payload);
      sessionStorage.setItem(TOKEN_KEY(code), JSON.stringify(res));
      stream?.getTracks().forEach((t) => t.stop());
      navigate(`/m/${code}/room`, { state: { token: res } });
    } catch (err) {
      setLobbyState('idle');
      setJoinError(err.message);
    } finally {
      setJoining(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 dark:bg-slate-950">
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading the meeting…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 px-4 dark:bg-slate-950">
        <div className="card max-w-md p-6 text-center">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Meeting not found</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
          <button type="button" onClick={() => navigate('/')} className="btn-primary mt-5">Back to home</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo to={user ? '/dashboard' : '/'} />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <div className="video-tile mirror">
            {stream && camOn ? (
              <video ref={videoRef} autoPlay playsInline muted />
            ) : (
              <div className="grid h-full w-full place-items-center bg-gradient-to-br from-slate-800 to-slate-900">
                <div className="text-center">
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white/10 text-2xl font-bold text-white">
                    {(user?.name || guestName || '?')[0]?.toUpperCase()}
                  </span>
                  <p className="mt-3 text-sm text-slate-300">
                    {mediaError ? 'Camera preview unavailable' : 'Camera is off'}
                  </p>
                </div>
              </div>
            )}
            <span className="absolute bottom-3 left-3 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white">
              {user?.name || guestName || 'You'}
            </span>
          </div>

          {mediaError && (
            <div role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              {mediaError}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMicOn((v) => !v)}
              className={`btn-ghost ${micOn ? '' : 'border-rose-300 text-rose-600 dark:border-rose-800 dark:text-rose-300'}`}
            >
              {micOn ? 'Mic on' : 'Mic off'}
            </button>
            <button
              type="button"
              onClick={() => setCamOn((v) => !v)}
              className={`btn-ghost ${camOn ? '' : 'border-rose-300 text-rose-600 dark:border-rose-800 dark:text-rose-300'}`}
            >
              {camOn ? 'Camera on' : 'Camera off'}
            </button>
          </div>
        </section>

        <section className="lg:col-span-2">
          <div className="card p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
              You’re joining
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {meeting.title}
            </h1>
            <p className="mt-1 font-mono text-sm text-slate-500 dark:text-slate-400">{meeting.code}</p>

            {meeting.waitingRoom && !user && (
              <p className="mt-3 rounded-xl bg-slate-100 px-3.5 py-2.5 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                This meeting has a waiting room. The host will let you in.
              </p>
            )}

            {!user && (
              <div className="mt-5">
                <label htmlFor="guestName" className="label">Your name</label>
                <input
                  id="guestName"
                  className="input"
                  placeholder="Mr. Shah"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  disabled={lobbyState === 'waiting'}
                />
              </div>
            )}

            <div className="mt-5 grid gap-3">
              <div>
                <label htmlFor="camera" className="label">Camera</label>
                <select
                  id="camera"
                  className="input"
                  value={cameraId}
                  onChange={(e) => {
                    setCameraId(e.target.value);
                    startPreview(e.target.value, micId);
                  }}
                >
                  <option value="">Default camera</option>
                  {devices.cameras.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mic" className="label">Microphone</label>
                <select
                  id="mic"
                  className="input"
                  value={micId}
                  onChange={(e) => {
                    setMicId(e.target.value);
                    startPreview(cameraId, e.target.value);
                  }}
                >
                  <option value="">Default microphone</option>
                  {devices.mics.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {joinError && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {joinError}
              </div>
            )}

            {lobbyState === 'waiting' ? (
              <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-brand-900/60 dark:bg-brand-950/40 dark:text-brand-200">
                <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-brand-500" />
                Waiting for the host to admit you…
              </div>
            ) : (
              <button type="button" onClick={join} className="btn-primary mt-5 w-full py-3" disabled={joining}>
                {joining ? 'Joining…' : 'Join now'}
              </button>
            )}

            <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
              Your camera and mic stay off until you join.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
