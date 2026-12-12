import { useEffect, useRef } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { resizedUrl } from "../lib/imageUrl.js";
import { safePause, safePlay } from "../lib/videoRules.js";
import styles from "./VideoViewer.module.css";

export default function VideoViewer({ item, startAt = 0, playing = false, label = "Video", closeLabel = "Close", onClose }) {
  const dialog = useRef(null);
  const video = useRef(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && typeof el.showModal === "function" && !el.open) {
      try {
        el.showModal();
      } catch {
        onClose?.(startAt);
      }
    }
    return () => {
      if (el?.open) el.close();
    };
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return undefined;
    const ready = () => {
      try {
        if (startAt > 0) el.currentTime = startAt;
      } catch {
        return;
      }
      if (playing) safePlay(el);
    };
    if (el.readyState >= 1) ready();
    else el.addEventListener("loadedmetadata", ready, { once: true });
    return () => {
      el.removeEventListener("loadedmetadata", ready);
      safePause(el);
    };
  }, []);

  const close = () => onClose?.(video.current?.currentTime ?? startAt);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label={label} onClose={close} onClick={(e) => e.target === dialog.current && close()}>
      <video ref={video} className={styles.video} src={item.url} poster={item.poster ? resizedUrl(item.poster, 1600) : undefined} controls playsInline preload="metadata" />
      {item.caption && <p className={styles.caption}>{item.caption}</p>}
      <button type="button" className={styles.close} aria-label={closeLabel} onClick={close}>
        <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
      </button>
    </dialog>
  );
}
