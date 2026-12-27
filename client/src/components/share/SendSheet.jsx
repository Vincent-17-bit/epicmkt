import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { whatsappLink } from "@epicmkt/shared";
import { drawOrderCards, pictureMode } from "../../lib/orderCard.js";
import styles from "./SendSheet.module.css";

// Shows the order picture before it goes. A phone shares the picture itself (the buyer picks the shop's chat); a computer copies it and opens
// the shop's chat to paste into. The text-only link is always there.
export default function SendSheet({ shop, rows, total, caption, whatsapp, textHref, onSent, onClose, heading = "Send your order", subtitle, choose, textLabel = "Send text only" }) {
  const ref = useRef(null);
  const [mode] = useState(pictureMode);
  const [files, setFiles] = useState(null);
  const [urls, setUrls] = useState([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    ref.current?.showModal?.();
    let live = true;
    let made = [];
    // Drawn as soon as the sheet opens: share() must run straight from the tap.
    drawOrderCards({ shop, rows, total, subtitle, ...(mode === "copy" ? { perPage: Infinity } : {}) })
      .then((out) => {
        if (!live) return;
        made = out.map((f) => URL.createObjectURL(f));
        setFiles(out);
        setUrls(made);
      })
      .catch(() => live && setNote("The picture could not be made. Send the text instead."));
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []); // the order as it was when the sheet opened

  const share = async () => {
    try {
      await navigator.share({ files, text: caption });
      onSent?.();
      onClose();
    } catch (error) {
      if (error?.name !== "AbortError") setNote("Sharing did not work. Send the text instead.");
    }
  };
  const copy = () => {
    navigator.clipboard.write([new window.ClipboardItem({ "image/png": files[0] })]).then(
      () => setNote("Picture copied. Paste it into the chat and press send."),
      () => setNote("The picture could not be copied. Send the text instead.")
    );
    onSent?.();
  };

  return createPortal(
    <dialog ref={ref} className={styles.sheet} aria-label={heading} onClose={onClose} onKeyDown={(e) => e.stopPropagation()}>
      <div className={styles.head}>
        <h2>{heading}</h2>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">×</button>
      </div>
      <div className={styles.preview}>
        {urls.length ? urls.map((u) => <img key={u} src={u} alt="Your order with a photo and details of each product" />) : <p>Preparing your pictures…</p>}
      </div>
      {note && <p className={styles.note} role="status">{note}</p>}
      {mode === "share" ? (
        <>
          <button type="button" className={styles.send} disabled={!files} onClick={share}>Send with photos</button>
          <p className={styles.hint}>{choose ?? `Then choose WhatsApp and ${shop}.`}</p>
        </>
      ) : !mode ? null : files ? (
        <a className={styles.send} href={whatsapp ? whatsappLink(whatsapp, caption) : `https://wa.me/?text=${encodeURIComponent(caption)}`} target="_blank" rel="noopener noreferrer" onClick={copy}>Copy picture and open chat</a>
      ) : (
        <button type="button" className={styles.send} disabled>Copy picture and open chat</button>
      )}
      <a className={styles.text} href={textHref} target="_blank" rel="noopener noreferrer" onClick={() => { onSent?.(); onClose(); }}>{textLabel}</a>
    </dialog>,
    document.body
  );
}
