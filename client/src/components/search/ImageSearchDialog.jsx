import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCamera, faImage, faXmark } from "@fortawesome/free-solid-svg-icons";
import { checkFile } from "../../lib/imageEmbed.js";
import { imageFromPaste } from "../../lib/imageQuery.js";
import styles from "./ImageSearchDialog.module.css";

const touch = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

export default function ImageSearchDialog({ open, onClose, onPick }) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const upload = useRef(null);
  const camera = useRef(null);
  const box = useRef(null);

  const take = (file) => {
    try {
      checkFile(file);
    } catch (e) {
      setError(e.message);
      return;
    }
    setError("");
    onPick(file);
  };

  useEffect(() => {
    if (!open) {
      setError("");
      setOver(false);
      return undefined;
    }
    const before = document.activeElement;
    box.current?.focus();
    const key = (event) => {
      if (event.key === "Escape") onClose();
    };
    const paste = (event) => {
      const file = imageFromPaste(event);
      if (file) {
        event.preventDefault();
        take(file);
      }
    };
    document.addEventListener("keydown", key);
    document.addEventListener("paste", paste);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("paste", paste);
      before?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const choose = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) take(file);
  };

  return createPortal(
    <div className={styles.scrim} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="image-search-title" tabIndex={-1} className={styles.box}>
        <header className={styles.head}>
          <h2 id="image-search-title" className={styles.title}>Search by image</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </header>
        <div
          className={styles.drop}
          data-over={over ? "" : undefined}
          onDragEnter={(event) => (event.preventDefault(), setOver(true))}
          onDragOver={(event) => (event.preventDefault(), setOver(true))}
          onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget) && setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            const file = event.dataTransfer?.files?.[0];
            if (file) take(file);
          }}
        >
          <FontAwesomeIcon icon={faImage} className={styles.icon} aria-hidden="true" />
          <p className={styles.hint}>Drag and drop a photo here</p>
          <p className={styles.or}>or</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => upload.current?.click()}>Upload a photo</button>
            {touch() && (
              <button type="button" className={styles.secondary} onClick={() => camera.current?.click()}>
                <FontAwesomeIcon icon={faCamera} aria-hidden="true" /> Take a photo
              </button>
            )}
          </div>
          <p className={styles.paste}>CTRL+V to paste a copied photo</p>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <input ref={upload} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif" hidden onChange={choose} data-testid="image-upload" />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={choose} data-testid="image-camera" />
      </div>
    </div>,
    document.body
  );
}
