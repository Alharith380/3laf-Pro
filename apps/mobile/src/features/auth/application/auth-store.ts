import { create } from 'zustand';
import { deleteToken, getToken, setToken } from '@/shared/storage/secure-store';
import type { User } from '@/features/auth/domain/types';

type AuthState = {
  token: string | null;
  user: User | null;
  ready: boolean;
  setSession: (token: string, user: User) => Promise<void>;
  setUser: (user: User) => void;
  bootstrap: () => Promise<void>;
  logout: () => Promise<void>;
};

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  ready: false,
  // The HTTP client reads the token from secure storage, so persist it before
  // announcing the session — otherwise every authenticated call is anonymous.
  setSession: async (token, user) => {
    await setToken(token);
    set({ token, user, ready: true });
  },
  setUser: (user) => set({ user }),
  bootstrap: async () => {
    const token = await getToken();
    if (!token) {
      set({ token: null, user: null, ready: true });
      return;
    }
    set({ token });
    try {
      const { apiRequest } = await import('@/shared/lib/http-client');
      const user = await apiRequest<User>('/auth/me');
      set({ user, ready: true });
    } catch (error) {
      if ((error as { status?: number }).status === 401) {
        await deleteToken();
        set({ token: null, user: null, ready: true });
      } else {
        set({ token, user: null, ready: true });
      }
    }
  },
  logout: async () => {
    await deleteToken();
    set({ token: null, user: null, ready: true });
  },
}));
