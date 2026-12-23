import { create } from 'zustand';

const KEY = 'meetspace-theme';

function initial() {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem(KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export const useThemeStore = create((set, get) => ({
  theme: initial(),
  init() {
    const theme = get().theme;
    apply(theme);
  },
  toggle() {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    apply(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      /* storage may be blocked — the toggle still works for this session */
    }
    set({ theme: next });
  },
}));
