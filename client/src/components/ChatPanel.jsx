import { useEffect, useRef, useState } from 'react';

function timeOf(value) {
  return new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export default function ChatPanel({ messages, selfId, onSend, onClose }) {
  const [text, setText] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  function submit(e) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    onSend(value);
    setText('');
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-l border-white/10 bg-slate-900 sm:w-80 lg:w-96">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <h2 className="text-sm font-semibold">In-meeting chat</h2>
        <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close chat">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-400">No messages yet. Say hello 👋</p>
        ) : (
          messages.map((m) => {
            const mine = m.socketId === selfId || (m.senderId && m.senderId === selfId);
            return (
              <div key={m.id || `${m.createdAt}-${m.text}`} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <span className="mb-1 text-[11px] text-slate-400">
                  {mine ? 'You' : m.senderName} · {timeOf(m.createdAt)}
                </span>
                <p
                  className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm ${
                    mine ? 'bg-brand-600 text-white' : 'bg-white/10 text-slate-100'
                  }`}
                >
                  {m.text}
                </p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex shrink-0 gap-2 border-t border-white/10 p-3">
        <label htmlFor="chat-input" className="sr-only">Message</label>
        <input
          id="chat-input"
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none"
          placeholder="Send a message…"
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn-primary px-4 py-2.5" disabled={!text.trim()}>
          Send
        </button>
      </form>
    </aside>
  );
}
