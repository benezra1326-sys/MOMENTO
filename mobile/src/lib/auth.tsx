import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, onSessionExpired, setSessionToken } from "./api";
import { writeToken } from "./storage";
import type { MyProfile } from "./types";

type AuthState = {
  status: "loading" | "signedOut" | "signedIn";
  me: MyProfile | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: { name: string; username: string; email: string; password: string; city: string; inviteCode?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  /** Ouvre la session reçue d'une connexion Google, Facebook ou Apple. */
  openSession: (reply: SessionReply) => Promise<void>;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

type SessionReply = { id?: string; username?: string; sessionToken?: string };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthState["status"]>("loading");
  const [me, setMe] = useState<MyProfile | null>(null);

  const refreshMe = useCallback(async () => {
    const profile = await api<MyProfile>("/api/me/profile");
    setMe(profile);
    setStatus("signedIn");
  }, []);

  const clear = useCallback(async () => {
    setSessionToken(null);
    await writeToken(null);
    setMe(null);
    setStatus("signedOut");
  }, []);

  useEffect(() => {
    onSessionExpired(() => void clear());
    refreshMe().catch(() => setStatus("signedOut"));
    return () => onSessionExpired(null);
  }, [refreshMe, clear]);

  const keep = useCallback(
    async (reply: SessionReply) => {
      if (reply.sessionToken) {
        setSessionToken(reply.sessionToken);
        await writeToken(reply.sessionToken);
      }
      await refreshMe();
    },
    [refreshMe],
  );

  const value = useMemo<AuthState>(
    () => ({
      status,
      me,
      refreshMe,
      openSession: keep,
      signIn: async (email, password) => keep(await api<SessionReply>("/api/auth/login", { body: { email, password } })),
      signUp: async (input) => keep(await api<SessionReply>("/api/auth/signup", { body: { ...input, acceptAge: true } })),
      signOut: async () => {
        await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        await clear();
      },
    }),
    [status, me, refreshMe, keep, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth hors AuthProvider");
  return ctx;
}
