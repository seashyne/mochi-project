// Zustand store holding live devices/sessions currently signed into the active Mochi account.
import { create } from 'zustand';
import {
  profileSessionsApi,
  type AccountSessionItem,
  type AccountSessionSurface
} from '../api/profileSessions';

export interface AccountSessionsState {
  sessions: AccountSessionItem[];
  currentSessionId: string | null;
  isLoading: boolean;
  error: string | null;
  refreshSessions: (token?: string | null) => Promise<void>;
  heartbeat: (surface: AccountSessionSurface, token?: string | null) => Promise<void>;
  revokeSession: (sessionId: string, token?: string | null) => Promise<boolean>;
  clear: () => void;
}

export const useAccountSessionsStore = create<AccountSessionsState>((set, get) => ({
  sessions: [],
  currentSessionId: null,
  isLoading: false,
  error: null,

  refreshSessions: async (token) => {
    set({ isLoading: true, error: null });
    try {
      const data = await profileSessionsApi.listSessions(token);
      set({
        sessions: data.sessions || [],
        currentSessionId: data.currentSessionId || null,
        isLoading: false
      });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Unable to load active devices'
      });
    }
  },

  heartbeat: async (surface, token) => {
    try {
      await profileSessionsApi.sendHeartbeat(surface, undefined, token);
      await get().refreshSessions(token);
    } catch {
      // Best-effort presence ping; auth store 401 handler covers revoked sessions.
    }
  },

  revokeSession: async (sessionId, token) => {
    try {
      await profileSessionsApi.revokeSession(sessionId, token);
      set((state) => ({
        sessions: state.sessions.filter((s) => s.id !== sessionId)
      }));
      return true;
    } catch {
      return false;
    }
  },

  clear: () => set({ sessions: [], currentSessionId: null, isLoading: false, error: null })
}));
