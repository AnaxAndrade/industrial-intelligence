import { create } from 'zustand';
import { type Plan, PLAN_META, verifyCredentials } from '@/auth/access';

export interface Session {
  email: string;
  plan: Plan;
  expiresAt: number;
}

const KEY = 'ergopy.session';
const SESSION_MS = 12 * 3600_000;

function load(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
    if (s && typeof s.email === 'string' && s.plan in PLAN_META && s.expiresAt > Date.now()) return s;
  } catch {
    /* ignore malformed storage */
  }
  localStorage.removeItem(KEY);
  return null;
}

interface AuthState {
  session: Session | null;
  signIn: (email: string, password: string) => Session | null;
  signOut: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: load(),
  signIn: (email, password) => {
    const plan = verifyCredentials(email, password);
    if (!plan) return null;
    const session = { email: email.trim().toLowerCase(), plan, expiresAt: Date.now() + SESSION_MS };
    localStorage.setItem(KEY, JSON.stringify(session));
    set({ session });
    return session;
  },
  signOut: () => {
    localStorage.removeItem(KEY);
    set({ session: null });
  },
}));

/** Plan of the signed-in user. Only call inside the authenticated shell. */
export const usePlan = (): Plan => useAuthStore((s) => s.session?.plan ?? 'footage');
