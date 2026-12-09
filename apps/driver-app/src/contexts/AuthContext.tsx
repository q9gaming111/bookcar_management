import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import type { AuthSession, Profile } from "@bookcar/shared";
import { repo } from "../lib/repo";

interface AuthContextValue {
  session: AuthSession | null;
  user: Profile | null;
  loading: boolean;
  signIn: (phone: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setLocalUser: (user: Profile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const next = await repo.getSession();
    setSession(next);
  }, []);

  useEffect(() => {
    let active = true;
    repo
      .getSession()
      .then((s) => {
        if (active) setSession(s);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsub = repo.onAuthStateChange((next) => {
      if (active) setSession(next);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const signIn = useCallback(async (phone: string, password: string) => {
    const next = await repo.signInWithPhone(phone, password);
    setSession(next);
  }, []);

  const signOut = useCallback(async () => {
    await repo.signOut();
    setSession(null);
  }, []);

  const setLocalUser = useCallback((user: Profile) => {
    setSession((prev) => (prev ? { ...prev, user } : prev));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signIn,
      signOut,
      refreshProfile,
      setLocalUser
    }),
    [session, loading, signIn, signOut, refreshProfile, setLocalUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
