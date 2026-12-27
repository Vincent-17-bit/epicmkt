import { useEffect, useRef, useState } from "react";
import { useAuth } from "./AuthContext.jsx";
import { IDLE_NOTICE, IDLE_NOTICE_KEY, idleState, readLastActive, writeLastActive } from "./idle.js";

const ACTIVITY = ["pointerdown", "keydown", "scroll", "touchstart"];

// Signs the admin out after 15 minutes without activity, with a warning (and a "Stay signed in" button) at 13.
export default function IdleGuard() {
  const { signOut } = useAuth();
  const last = useRef(Date.now());
  const [state, setState] = useState({ phase: "active", secondsLeft: 0 });

  useEffect(() => {
    // Another tab may have been used more recently than this one.
    const latest = () => Math.max(last.current, readLastActive() ?? 0);
    writeLastActive(last.current);
    const touch = () => {
      // Once the warning shows, only the button counts: a stray mouse move should not hide a real countdown.
      const now = Date.now();
      if (idleState(now, latest()).phase !== "active") return;
      // Scrolling fires constantly, so write at most every few seconds.
      if (now - latest() > 5000) writeLastActive(now);
      last.current = now;
    };
    ACTIVITY.forEach((name) => window.addEventListener(name, touch, { passive: true }));
    const timer = setInterval(() => {
      const next = idleState(Date.now(), latest());
      setState(next);
      if (next.phase === "expired") {
        clearInterval(timer);
        try {
          sessionStorage.setItem(IDLE_NOTICE_KEY, IDLE_NOTICE);
        } catch {
          /* private mode: the notice is a courtesy */
        }
        signOut();
      }
    }, 1000);
    return () => {
      ACTIVITY.forEach((name) => window.removeEventListener(name, touch));
      clearInterval(timer);
    };
  }, [signOut]);

  if (state.phase !== "warning") return null;
  const minutes = Math.floor(state.secondsLeft / 60);
  const seconds = String(state.secondsLeft % 60).padStart(2, "0");
  return (
    <div className="admin-idle" role="alertdialog" aria-live="assertive" aria-label="Signing out soon">
      <p>You will be signed out in {minutes}:{seconds} because you have not been active.</p>
      <button
        type="button"
        className="primary-button"
        onClick={() => {
          last.current = Date.now();
          writeLastActive(last.current);
          setState({ phase: "active", secondsLeft: 0 });
        }}
      >
        Stay signed in
      </button>
    </div>
  );
}
