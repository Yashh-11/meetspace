export default function Toast({ text }) {
  return (
    <div
      role="status"
      className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-xl ring-1 ring-white/10"
    >
      {text}
    </div>
  );
}
