import { create } from "zustand";
import { type User, getStoredToken, setStoredToken } from "@/lib/api";

interface AuthState {
  token: string | null;
  user: User | null;
  dark: boolean;
  setAuth: (token: string, user: User) => void;
  setUser: (user: User) => void;
  logout: () => void;
  toggleDark: () => void;
}

const DARK_KEY = "fosho_dark_mode";

export const useAuthStore = create<AuthState>((set) => ({
  token: getStoredToken(),
  user: null,
  dark: localStorage.getItem(DARK_KEY) === "1",
  setAuth: (token, user) => {
    setStoredToken(token);
    set({ token, user });
  },
  setUser: (user) => set({ user }),
  logout: () => {
    setStoredToken(null);
    set({ token: null, user: null });
  },
  toggleDark: () =>
    set((s) => {
      const next = !s.dark;
      localStorage.setItem(DARK_KEY, next ? "1" : "0");
      return { dark: next };
    }),
}));
