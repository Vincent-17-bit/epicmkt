import { useCallback, useEffect, useRef, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowsRotate } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@epicmkt/ui";
import { AWAY_LONG_MS, CHECK_EVERY_MS, isBusy } from "../../lib/appUpdate.js";
import styles from "./UpdatePrompt.module.css";

/**
 * Looks for a new version when the app opens, is returned to, comes back online, and every few minutes. Once one is
 * ready it says so at once. Someone coming back after a long time away, with nothing under way, is simply given it.
 */
export default function UpdatePrompt() {
  const registration = useRef(null);
  const returnedAfterAway = useRef(false);
  const [takenOver, setTakenOver] = useState(false);

  const check = useCallback(() => {
    if (navigator.onLine === false) return;
    registration.current?.update().catch(() => {});
  }, []);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_url, found) {
      if (!found) return;
      registration.current = found;
      check();
    }
  });
  const ready = needRefresh || takenOver;

  const reload = useCallback(async () => {
    try {
      await updateServiceWorker(true);
    } catch {
      /* reload anyway */
    }
    window.location.reload();
  }, [updateServiceWorker]);

  // The new version takes over by itself (see vite.config.js), and this page is then the old one. The very first
  // takeover on a first visit is not an update.
  useEffect(() => {
    const workers = navigator.serviceWorker;
    if (!workers) return undefined;
    let controlled = Boolean(workers.controller);
    const onChange = () => {
      if (controlled) setTakenOver(true);
      controlled = true;
    };
    workers.addEventListener("controllerchange", onChange);
    return () => workers.removeEventListener("controllerchange", onChange);
  }, []);

  useEffect(() => {
    let hiddenAt = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      returnedAfterAway.current = hiddenAt !== null && Date.now() - hiddenAt >= AWAY_LONG_MS;
      hiddenAt = null;
      if (returnedAfterAway.current && ready && !isBusy()) reload();
      else check();
    };
    // The first touch or key press means they are using it: from then on only the button reloads.
    const onUse = () => {
      returnedAfterAway.current = false;
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onUse, true);
    window.addEventListener("keydown", onUse, true);
    window.addEventListener("online", check);
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onUse, true);
      window.removeEventListener("keydown", onUse, true);
      window.removeEventListener("online", check);
      clearInterval(timer);
    };
  }, [ready, check, reload]);

  // Found just after they came back, before they touched anything.
  useEffect(() => {
    if (ready && returnedAfterAway.current && !isBusy()) reload();
  }, [ready, reload]);

  if (!ready) return null;

  return (
    <div role="alert" className={styles.prompt}>
      <p className={styles.text}>
        <FontAwesomeIcon icon={faArrowsRotate} />
        A new version of EpicMKT is ready.
      </p>
      <div className={styles.actions}>
        <Button size="sm" onClick={reload}>
          Update now
        </Button>
      </div>
    </div>
  );
}
