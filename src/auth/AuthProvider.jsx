import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabase, supabaseConfigured } from "../lib/supabase.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = still loading
  const [profile, setProfile] = useState(null);
  const [platformRole, setPlatformRole] = useState(null);
  const [mfa, setMfa] = useState({ checked: false, pending: false });

  useEffect(() => {
    if (!supabaseConfigured) {
      setSession(null);
      return undefined;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    // Keep this callback synchronous: awaiting Supabase calls inside it can deadlock the client.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id ?? null;

  // If the account has two-factor enabled, a password-only session is not enough to enter the app.
  // `sessionKey` changes for every distinct state (loading / signed out / each token) so this always re-runs.
  const sessionKey = session === undefined ? "loading" : session ? session.access_token : "none";
  useEffect(() => {
    if (session === undefined) {
      setMfa({ checked: false, pending: false });
      return undefined;
    }
    if (session === null) {
      setMfa({ checked: true, pending: false });
      return undefined;
    }
    let cancelled = false;
    setMfa((m) => ({ ...m, checked: false }));
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (cancelled) return;
      setMfa({ checked: true, pending: data?.nextLevel === "aal2" && data?.currentLevel !== "aal2" });
    });
    return () => {
      cancelled = true;
    };
  }, [sessionKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setPlatformRole(null);
      return;
    }
    const [{ data: p }, { data: role }] = await Promise.all([
      supabase.from("profiles").select("id,email,full_name,job_title,account_status").eq("id", userId).maybeSingle(),
      supabase.rpc("get_my_platform_role"),
    ]);
    setProfile(p ?? null);
    setPlatformRole(role ?? null);
  }, [userId]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile, session?.access_token]); // re-check the platform role after an MFA step-up changes the token

  const value = useMemo(
    () => ({
      session: session ?? null,
      user: session?.user ?? null,
      loading: session === undefined || !mfa.checked,
      mfaPending: mfa.pending,
      profile,
      platformRole,
      refreshProfile,
      signOut: () => supabase.auth.signOut(),
    }),
    [session, profile, platformRole, refreshProfile, mfa],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
