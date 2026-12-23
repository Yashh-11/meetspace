import { create } from 'zustand';
import { api } from '../lib/api.js';

export const useAuthStore = create((set) => ({
  user: null,
  loading: true,
  error: null,

  async bootstrap() {
    set({ loading: true });
    try {
      const { user } = await api.me();
      set({ user, loading: false, error: null });
    } catch {
      set({ user: null, loading: false });
    }
  },

  async login(email, password) {
    set({ error: null });
    try {
      const { user } = await api.login({ email, password });
      set({ user });
      return user;
    } catch (err) {
      set({ error: err.message });
      throw err;
    }
  },

  async register(name, email, password) {
    set({ error: null });
    try {
      const { user } = await api.register({ name, email, password });
      set({ user });
      return user;
    } catch (err) {
      set({ error: err.message });
      throw err;
    }
  },

  async logout() {
    try {
      await api.logout();
    } finally {
      set({ user: null });
    }
  },

  clearError() {
    set({ error: null });
  },
}));
