import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { configError, isLive, supabase } from "../lib/supabaseClient.js";

import { setDownloader } from "../lib/downloadStamp.js";
import { IDLE_NOTICE, IDLE_NOTICE_KEY, sessionWentStale, writeLastActive } from "./idle.js";

const AuthContext = createContext(null);

const DEMO_ADMIN = { userId: "demo", role: "owner", email: null, displayName: "Demo admin" };
const IDLE = { userId: null, state: "idle", admin: null, message: null };
const NOT_CONFIGURED = { error: new Error(configError ?? "Supabase is not configured.") };

// status: loading | signedOut | recovering | admin | error
// "admin" means a Supabase session exists and this user has a row in public.admins.
// "recovering" means the person proved their email with a reset code and must now choose a new
// password: they are NOT let into the admin until that is done.
export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(null);
  const [sessionReady, setSessionReady] = useState(!supabase);
  const [adminState, setAdminState] = useState(IDLE);
  const [denied, setDenied] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    // Decided before anything can record new activity. Until then, the library's own announcements are ignored,
    // so a stale saved session is never shown, not even for a moment.
    const stale = sessionWentStale(Date.now());
    let checked = false;

    supabase.auth.getSession()
      .then(async ({ data }) => {
        let saved = data.session ?? null;
        // A saved session that sat unused past the idle limit (closed tab, sleeping laptop) is ended, not resumed.
        if (saved && stale) {
          try {
            sessionStorage.setItem(IDLE_NOTICE_KEY, IDLE_NOTICE);
          } catch {
            /* private mode: the notice is a courtesy */
          }
          await supabase.auth.signOut({ scope: "local" });
          saved = null;
        }
        checked = true;
        if (!active) return;
        setSession(saved);
        setSessionReady(true);
      })
      .catch(() => {
        checked = true;
        if (active) setSessionReady(true);
      });

    // Keep this callback synchronous: calling other Supabase methods inside it can deadlock supabase-js.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (!checked) return; // the saved session is handled by getSession above, after the idle check
      setSession(next ?? null);
      setSessionReady(true);
      if (event === "SIGNED_OUT") queryClient.clear();
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const userId = session?.user?.id ?? null;
  const userEmail = session?.user?.email ?? null;

  useEffect(() => {
    if (!supabase || !userId || recovering) {
      setAdminState(IDLE);
      return undefined;
    }
    let active = true;
    setAdminState({ userId, state: "loading", admin: null, message: null });

    supabase
      .from("admins")
      .select("user_id, role, email, display_name")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAdminState({ userId, state: "error", admin: null, message: error.message });
          return;
        }
        if (!data) {
          // Signed in, but not an admin (a seller or a stray account): do not keep the session.
          setDenied(true);
          setAdminState({ userId, state: "none", admin: null, message: null });
          supabase.auth.signOut({ scope: "local" });
          return;
        }
        setAdminState({
          userId,
          state: "ok",
          message: null,
          admin: {
            userId: data.user_id,
            role: data.role,
            email: data.email ?? userEmail,
            displayName: data.display_name,
          },
        });
      });

    return () => {
      active = false;
    };
  }, [userId, userEmail, attempt, recovering]);

  const signIn = useCallback(async (email, password) => {
    if (!supabase) return NOT_CONFIGURED;
    setDenied(false);
    writeLastActive(Date.now());
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return { error: error ?? null };
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut({ scope: "local" });
  }, []);

  // ---- Forgot password: email -> code -> new password -> sign in again --------------------------------
  const sendRecoveryCode = useCallback(async (email) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    return { error: error ?? null };
  }, []);

  const verifyRecoveryCode = useCallback(async (email, code) => {
    if (!supabase) return NOT_CONFIGURED;
    setDenied(false);
    writeLastActive(Date.now());
    setRecovering(true); // before the session appears, so the admin lookup never runs half-way
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: "recovery" });
    if (error) {
      setRecovering(false);
      return { error };
    }
    return { error: null };
  }, []);

  const cancelRecovery = useCallback(async () => {
    if (supabase) await supabase.auth.signOut({ scope: "local" });
    setRecovering(false);
  }, []);

  const finishRecovery = useCallback(async (password) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error };
    // A forgotten password may mean someone else has a session: end all of them, then sign in fresh.
    await supabase.auth.signOut({ scope: "global" });
    setRecovering(false);
    return { error: null };
  }, []);

  // ---- Change password while signed in: code to the account email, then the new password --------------
  const sendChangeCode = useCallback(async () => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.reauthenticate();
    return { error: error ?? null };
  }, []);

  const changePassword = useCallback(async (password, code) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.updateUser({ password, nonce: code });
    if (error) return { error };
    await supabase.auth.signOut({ scope: "others" }); // other devices must sign in again
    return { error: null };
  }, []);

  // ---- Where am I signed in -------------------------------------------------------------------------
  const listSessions = useCallback(async () => {
    if (!supabase) return { error: NOT_CONFIGURED.error, sessions: [] };
    const { data, error } = await supabase.rpc("admin_my_sessions");
    if (error) return { error, sessions: [] };
    return {
      error: null,
      sessions: (data ?? []).map((row) => ({
        id: row.id,
        createdAt: row.created_at,
        lastActiveAt: row.updated_at ?? row.created_at,
        userAgent: row.user_agent,
        ip: row.ip,
      })),
    };
  }, []);

  const signOutOthers = useCallback(async () => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.signOut({ scope: "others" });
    return { error: error ?? null };
  }, []);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(() => {
    let status;
    if (!isLive) status = "admin";
    else if (!supabase) status = "signedOut";
    else if (!sessionReady) status = "loading";
    else if (!userId) status = "signedOut";
    else if (recovering) status = "recovering";
    else if (adminState.userId !== userId) status = "loading";
    else if (adminState.state === "ok") status = "admin";
    else if (adminState.state === "error") status = "error";
    else status = "loading";

    return {
      status,
      admin: isLive ? adminState.admin : DEMO_ADMIN,
      demo: !isLive,
      denied,
      errorMessage: adminState.message,
      configError,
      signIn,
      signOut,
      sendRecoveryCode,
      verifyRecoveryCode,
      cancelRecovery,
      finishRecovery,
      sendChangeCode,
      changePassword,
      listSessions,
      signOutOthers,
      retry,
    };
  }, [
    sessionReady, userId, recovering, adminState, denied,
    signIn, signOut, sendRecoveryCode, verifyRecoveryCode, cancelRecovery, finishRecovery,
    sendChangeCode, changePassword, listSessions, signOutOthers, retry,
  ]);

  useEffect(() => setDownloader(value.admin?.displayName || value.admin?.email), [value.admin]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
