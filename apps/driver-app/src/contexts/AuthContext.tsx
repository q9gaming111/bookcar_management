import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import { useQueryClient } from "@tanstack/react-query";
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
  const queryClient = useQueryClient();
  const sessionIdentity = useRef<string | undefined>(undefined);

  const updateSession = useCallback((next: AuthSession | null) => {
    const identity = next ? `${next.user.id}:${next.user.role}` : undefined;
    if (sessionIdentity.current !== identity) {
      queryClient.clear();
      sessionIdentity.current = identity;
    }
    setSession(next);
    setLoading(false);
  }, [queryClient]);

  useEffect(() => repo.onAuthStateChange(updateSession), [updateSession]);

  const refreshProfile = useCallback(async () => {
    const identity = sessionIdentity.current;
    const next = await repo.getSession();
    if (identity === sessionIdentity.current) updateSession(next);
  }, [updateSession]);

  const signIn = useCallback(async (phone: string, password: string) => {
    const next = await repo.signInWithPhone(phone, password);
    updateSession(next);
  }, [updateSession]);

  const signOut = useCallback(async () => {
    await repo.signOut();
    updateSession(null);
  }, [updateSession]);

  const setLocalUser = useCallback((user: Profile) => {
    setSession((prev) => (prev?.user.id === user.id ? { ...prev, user } : prev));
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
