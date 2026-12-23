import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Mesh } from '../lib/mesh.js';
import { api } from '../lib/api.js';
import { useAuthStore } from '../store/authStore.js';
import VideoTile from '../components/VideoTile.jsx';
import ChatPanel from '../components/ChatPanel.jsx';
import PeoplePanel from '../components/PeoplePanel.jsx';
import ControlBar from '../components/ControlBar.jsx';
import Toast from '../components/Toast.jsx';

const TOKEN_KEY = (code) => `meetspace:token:${code}`;

export default function MeetingRoom() {
  const { code } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);

  const [session] = useState(() => {
    if (location.state?.token) return location.state.token;
    try {
      const raw = sessionStorage.getItem(TOKEN_KEY(code));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [status, setStatus] = useState('connecting'); // connecting | connected | reconnecting | ended | error
  const [error, setError] = useState('');
  const [peers, setPeers] = useState([]); // [{socketId, name, role, isHost, media, handRaised}]
  const [remoteStreams, setRemoteStreams] = useState({}); // socketId -> MediaStream
  const [localStream, setLocalStream] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [panel, setPanel] = useState(null); // 'chat' | 'people' | null
  const [messages, setMessages] = useState([]);
  const [unread, setUnread] = useState(0);
  const [lobby, setLobby] = useState([]);
  const [toast, setToast] = useState('');
  const [reactions, setReactions] = useState([]);
  const [elapsed, setElapsed] = useState(0);

  const socketRef = useRef(null);
  const meshRef = useRef(null);
  const localStreamRef = useRef(null);
  const cameraTrackRef = useRef(null);
  const screenTrackRef = useRef(null);
  const panelRef = useRef(null);
  const selfIdRef = useRef(null);
  const endedRef = useRef(false);
  const startedAtRef = useRef(Date.now());

  panelRef.current = panel;

  const showToast = useCallback((text) => setToast(text), []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  // ---- acquire local media ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = s;
        cameraTrackRef.current = s.getVideoTracks()[0] || null;
        setLocalStream(s);
      } catch {
        if (!cancelled) {
          setError('Camera or microphone permission was denied. You can still see and hear others.');
          setCamOn(false);
          setMicOn(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ---- socket + mesh ----
  useEffect(() => {
    if (!session) {
      navigate(`/m/${code}`, { replace: true });
      return undefined;
    }

    const socket = io({ auth: { token: session.token }, transports: ['websocket'], reconnection: true });
    socketRef.current = socket;

    const mesh = new Mesh({
      socket,
      iceServers: session.iceServers,
      localStream: localStreamRef.current,
      onRemoteStream: (peerId, stream) => {
        setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
      },
      onPeerGone: (peerId) => {
        setRemoteStreams((prev) => {
          const next = { ...prev };
          delete next[peerId];
          return next;
        });
      },
    });
    meshRef.current = mesh;

    socket.on('connect', () => {
      setStatus('connected');
      socket.emit('room:join', {}, async (res) => {
        if (res?.error) {
          setError(res.error);
          setStatus('error');
          return;
        }
        selfIdRef.current = res.you.socketId;
        setPeers(res.peers);
        for (const peer of res.peers) {
          
          await mesh.offerTo(peer.socketId);
        }
        if (res.you.isHost) socket.emit('lobby:list');
      });
    });

    socket.on('disconnect', () => {
      if (!endedRef.current) setStatus('reconnecting');
    });
    socket.on('connect_error', (err) => {
      setError(err.message || 'Could not connect to the meeting');
      setStatus('error');
    });

    socket.on('room:peers', (list) => setPeers(list.filter((p) => p.socketId !== selfIdRef.current)));
    socket.on('room:peer-joined', (peer) => {
      setPeers((prev) => (prev.some((p) => p.socketId === peer.socketId) ? prev : [...prev, peer]));
    });
    socket.on('room:peer-left', ({ socketId }) => {
      setPeers((prev) => prev.filter((p) => p.socketId !== socketId));
    });
    socket.on('room:media', ({ socketId, media }) => {
      setPeers((prev) => prev.map((p) => (p.socketId === socketId ? { ...p, media } : p)));
    });
    socket.on('room:hand', ({ socketId, raised }) => {
      setPeers((prev) => prev.map((p) => (p.socketId === socketId ? { ...p, handRaised: raised } : p)));
    });

    socket.on('chat:new', (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (panelRef.current !== 'chat') setUnread((n) => n + 1);
    });

    socket.on('lobby:list', (list) => setLobby(list));
    socket.on('lobby:request', (entry) => setLobby((prev) => [...prev.filter((p) => p.socketId !== entry.socketId), entry]));

    socket.on('reaction:new', ({ name, emoji }) => {
      const id = `${Date.now()}-${Math.random()}`;
      setReactions((prev) => [...prev, { id, name, emoji }]);
      setTimeout(() => setReactions((prev) => prev.filter((r) => r.id !== id)), 2200);
    });

    socket.on('host:remove', ({ reason }) => {
      endedRef.current = true;
      setStatus('ended');
      setError(reason || 'You were removed from the meeting');
      cleanup();
    });

    socket.on('meeting:ended', () => {
      endedRef.current = true;
      setStatus('ended');
      cleanup();
    });

    return () => {
      cleanup();
    };
    
  }, [session]);

  function cleanup() {
    meshRef.current?.destroy();
    meshRef.current = null;
    socketRef.current?.disconnect();
    socketRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenTrackRef.current?.stop();
  }

  // ---- load chat history once connected ----
  useEffect(() => {
    if (status !== 'connected') return;
    api
      .getMessages(code)
      .then((res) => setMessages(res.messages))
      .catch(() => {
        /* history is optional; live chat still works */
      });
  }, [status, code]);

  // ---- controls ----
  function toggleMic() {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicOn(track.enabled);
    socketRef.current?.emit('media:state', { audio: track.enabled, video: camOn });
  }

  function toggleCam() {
    const track = cameraTrackRef.current;
    if (!track) return;
    track.enabled = !track.enabled;
    setCamOn(track.enabled);
    socketRef.current?.emit('media:state', { audio: micOn, video: track.enabled });
  }

  async function toggleShare() {
    if (sharing) {
      screenTrackRef.current?.stop();
      screenTrackRef.current = null;
      if (cameraTrackRef.current) await meshRef.current?.replaceVideoTrack(cameraTrackRef.current);
      setSharing(false);
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = screen.getVideoTracks()[0];
      screenTrackRef.current = track;
      await meshRef.current?.replaceVideoTrack(track);
      setSharing(true);
      track.onended = async () => {
        screenTrackRef.current = null;
        if (cameraTrackRef.current) await meshRef.current?.replaceVideoTrack(cameraTrackRef.current);
        setSharing(false);
      };
    } catch {
      showToast('Screen sharing was cancelled');
    }
  }

  function leave() {
    cleanup();
    navigate(`/m/${code}/ended`, { replace: true });
  }

  async function endForAll() {
    try {
      await api.endMeeting(code);
    } catch {
      /* the socket event below is the authoritative path */
    }
    socketRef.current?.emit('meeting:end', {});
  }

  function sendReaction(emoji) {
    socketRef.current?.emit('reaction:send', { emoji });
  }

  function raiseHand() {
    const raised = !peers.some((p) => p.socketId === selfIdRef.current && p.handRaised);
    socketRef.current?.emit('hand:raise', { raised });
  }

  const self = useMemo(
    () => ({
      socketId: selfIdRef.current,
      name: session?.displayName || user?.name || 'You',
      isHost: session?.role === 'host',
      media: { audio: micOn, video: camOn },
    }),
    [session, user, micOn, camOn]
  );

  const tiles = useMemo(() => {
    const list = [
      { key: 'self', name: self.name, stream: localStream, muted: true, mirror: !sharing, isSelf: true, media: self.media, handRaised: false },
    ];
    for (const p of peers) {
      list.push({
        key: p.socketId,
        name: p.name,
        stream: remoteStreams[p.socketId] || null,
        muted: false,
        mirror: false,
        isSelf: false,
        media: p.media,
        handRaised: p.handRaised,
        isHost: p.isHost,
      });
    }
    return list;
  }, [self, peers, localStream, remoteStreams, sharing]);

  const gridCols =
    tiles.length <= 1 ? 'grid-cols-1' : tiles.length <= 4 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  if (status === 'ended') {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-950 px-4">
        <div className="card max-w-md p-7 text-center">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Meeting ended</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {error || 'The host ended this meeting for everyone.'}
          </p>
          <button type="button" onClick={() => navigate(user ? '/dashboard' : '/')} className="btn-primary mt-5">
            {user ? 'Back to dashboard' : 'Back to home'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-violet-600 text-white">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <rect x="2.5" y="6" width="12" height="12" rx="3" fill="currentColor" />
              <path d="M15.5 10.5 21 7.5v9l-5.5-3v-3Z" fill="currentColor" opacity=".8" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{session?.meeting?.title || 'Meeting'}</p>
            <p className="truncate font-mono text-xs text-slate-400">{code}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          {status === 'reconnecting' && (
            <span className="badge bg-amber-500/15 text-amber-300">Reconnecting…</span>
          )}
          <span className="hidden sm:inline">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</span>
          <span className="badge bg-white/10 text-slate-200">{tiles.length} in call</span>
        </div>
      </header>

      {error && (
        <div role="alert" className="mx-4 mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-200">
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            <div className={`grid gap-3 ${gridCols}`}>
              {tiles.map(({ key, ...tile }) => (
                <VideoTile key={key} {...tile} />
              ))}
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
              <div className="flex gap-2">
                {reactions.map((r) => (
                  <span key={r.id} className="reaction-float rounded-full bg-white/10 px-3 py-1.5 text-2xl backdrop-blur">
                    {r.emoji}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <ControlBar
            micOn={micOn}
            camOn={camOn}
            sharing={sharing}
            panel={panel}
            unread={unread}
            isHost={session?.role === 'host'}
            lobbyCount={lobby.length}
            onToggleMic={toggleMic}
            onToggleCam={toggleCam}
            onToggleShare={toggleShare}
            onTogglePanel={(name) => {
              setPanel((p) => (p === name ? null : name));
              if (name === 'chat') setUnread(0);
            }}
            onReaction={sendReaction}
            onRaiseHand={raiseHand}
            onLeave={leave}
            onEndAll={endForAll}
          />
        </main>

        {panel === 'chat' && (
          <ChatPanel
            messages={messages}
            selfId={selfIdRef.current}
            onSend={(text) => socketRef.current?.emit('chat:send', { text })}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === 'people' && (
          <PeoplePanel
            peers={peers}
            self={self}
            lobby={lobby}
            isHost={session?.role === 'host'}
            onAdmit={(socketId) => socketRef.current?.emit('lobby:admit', { socketId })}
            onDeny={(socketId) => socketRef.current?.emit('lobby:deny', { socketId })}
            onRemove={(socketId) => socketRef.current?.emit('host:remove', { socketId })}
            onClose={() => setPanel(null)}
          />
        )}
      </div>

      {toast && <Toast text={toast} />}
    </div>
  );
}
