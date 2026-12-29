import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { whatsappLink } from "@epicmkt/shared";
import { captionFor, drawOrderCards, pictureMode } from "../../lib/orderCard.js";
import styles from "./SendSheet.module.css";

// The picture and its few words, before they go. A phone hands both to whichever app the buyer picks (WhatsApp, Telegram, Messages, email);
// a computer copies the picture and opens the shop's WhatsApp chat to paste into. No link is ever sent. A browser that can do neither sends the
// words alone.
export default function SendSheet({ shop, rows, total = "", label = "", whatsapp = "", onSent, onClose, heading = "Send your order" }) {
  const caption = captionFor({ rows, total, label });
  const chatHref = whatsapp ? whatsappLink(whatsapp, "") : "https://wa.me/";
  const textHref = whatsapp ? whatsappLink(whatsapp, caption) : `https://wa.me/?text=${encodeURIComponent(caption)}`;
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
    drawOrderCards({ shop, rows, total, label, ...(mode === "copy" ? { perPage: Infinity } : {}) })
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
      await navigator.share({ files }); // the card alone: everything is written on it
      onSent?.();
      onClose();
    } catch (error) {
      if (error?.name !== "AbortError") setNote("Sharing did not work. Send the text instead.");
    }
  };
  const saveAndOpen = () => {
    for (const [i, url] of urls.entries()) {
      const a = document.createElement("a");
      a.href = url;
      a.download = `order-${i + 1}.png`;
      a.click();
    }
    setNote("Card saved. Attach it in the chat.");
    onSent?.();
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
      {mode === "share" && !note && <button type="button" className={styles.send} disabled={!files} onClick={share}>Send</button>}
      {mode === "copy" && files && !note && (
        <a className={styles.send} href={chatHref} target="_blank" rel="noopener noreferrer" onClick={copy}>Copy picture and open WhatsApp</a>
      )}
      {/* The share list only offers people the buyer already has: this reaches a shop that is new to them. */}
      {mode === "share" && whatsapp && urls.length > 0 && !note && (
        <a className={styles.text} href={chatHref} target="_blank" rel="noopener noreferrer" onClick={saveAndOpen}>Save card and open {shop}’s chat</a>
      )}
      {mode !== "share" && urls.length > 0 && <a className={styles.text} href={urls[0]} download="order.png">Download picture</a>}
      {(!mode || note) && (
        <a className={styles.text} href={textHref} target="_blank" rel="noopener noreferrer" onClick={() => { onSent?.(); onClose(); }}>Send text only</a>
      )}
    </dialog>,
    document.body
  );
}
