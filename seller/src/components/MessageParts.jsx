import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPaperclip } from "@fortawesome/free-solid-svg-icons";
import { PROOF_ACCEPT, PROOF_MAX_FILES, checkProofBatch } from "@epicmkt/shared";
import { formatDateTime } from "@epicmkt/shared/billing";
import * as api from "../api/index.js";
import { errorText } from "../lib/errors.js";
import ui from "../styles/ui.module.css";
import Ticks from "./Ticks.jsx";
import styles from "./messageParts.module.css";

const TYPE_LABEL = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP" };
export const sizeText = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Files that came with a message. A short lived link is made when the seller clicks Open. */
export function AttachmentList({ files }) {
  const [error, setError] = useState("");
  if (!files?.length) return null;
  const open = async (file) => {
    setError("");
    try {
      window.open(await api.openAttachment(file.path), "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(errorText(err));
    }
  };
  return (
    <div>
      <ul className={styles.files} aria-label="Attachments">
        {files.map((f) => (
          <li key={f.id} className={styles.file}>
            <span>{f.name} · {TYPE_LABEL[f.mime] ?? "File"} · {sizeText(f.size)}</span>
            <button type="button" className={`${ui.btn} ${ui.btnGhost}`} onClick={() => open(f)} aria-label={`Open ${f.name}`}>Open</button>
          </li>
        ))}
      </ul>
      {error && <p className={ui.error} role="alert">{error}</p>}
    </div>
  );
}

/** One message in a conversation. Replies sit further in, so nested replies stay readable. */
export function MessageBubble({ m, receipt, onEdit }) {
  const mine = m.sender === "seller";
  return (
    <li className={styles.bubble} data-mine={mine} data-testid="thread-message" data-sender={m.sender} style={{ marginInlineStart: `${Math.min(m.depth ?? 0, 4) * 1.25}rem` }}>
      <div className={styles.who}>
        <strong>{mine ? "You" : "EpicMKT"}</strong>
        <time dateTime={m.createdAt}>{formatDateTime(m.createdAt)}</time>
        {m.editedAt && <span className={styles.edited}>edited</span>}
        {mine && <Ticks state={receipt} />}
        {onEdit && <button type="button" className={styles.edit} onClick={() => onEdit(m)}>Edit</button>}
      </div>
      <p className={styles.body}>{m.body}</p>
      <AttachmentList files={m.attachments} />
    </li>
  );
}

/** Reply text and up to 3 files. onSend({ body, files }) sends it. With `editing`, the sent text is put back and Send saves it. */
export function ReplyBox({ id, onSend, label = "Your reply", editing = null, onSaveEdit, onCancelEdit }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const area = useRef(null);
  useEffect(() => {
    setText(editing?.body ?? "");
    setError("");
    if (editing) area.current?.focus();
  }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (e) => {
    const next = [...files, ...Array.from(e.target.files ?? [])];
    e.target.value = "";
    const check = checkProofBatch(next);
    if (check.error) return setError(`${errorText({ code: check.error })}${check.file ? ` (${check.file})` : ""}`);
    setError("");
    setFiles(next);
  };
  const send = async (e) => {
    e.preventDefault();
    setError("");
    if (!text.trim() && (editing || !files.length)) return setError(errorText({ code: "reply_too_short" }));
    setBusy(true);
    try {
      if (editing) await onSaveEdit({ id: editing.id, body: text.trim() });
      else await onSend({ body: text.trim(), files });
      setText("");
      if (!editing) setFiles([]);
    } catch (err) {
      setError(`${errorText(err)}${err.file ? ` (${err.file})` : ""}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} noValidate className={`${ui.field} ${styles.reply}`}>
      <label className={ui.label} htmlFor={`msg-${id}`}>{editing ? "Editing your message" : label}</label>
      <textarea ref={area} id={`msg-${id}`} className={ui.input} value={text} rows={3} maxLength={2000} onChange={(e) => setText(e.target.value)} aria-invalid={error ? true : undefined} />
      {files.length > 0 && !editing && (
        <ul className={styles.files} aria-label="Files to send">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className={styles.file}>
              <span>{f.name} · {sizeText(f.size)}</span>
              <button type="button" className={`${ui.btn} ${ui.btnGhost}`} onClick={() => setFiles(files.filter((_, k) => k !== i))} aria-label={`Remove ${f.name}`}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className={ui.error} role="alert">{error}</p>}
      <div className={styles.bar}>
        <input ref={input} type="file" accept={PROOF_ACCEPT} multiple hidden onChange={pick} data-testid={`msg-file-${id}`} />
        <button type="button" className={styles.attach} onClick={() => input.current?.click()} disabled={busy || Boolean(editing) || files.length >= PROOF_MAX_FILES}><FontAwesomeIcon icon={faPaperclip} aria-hidden="true" /> Attach a file</button>
        {editing && <button type="button" className={styles.attach} onClick={onCancelEdit} disabled={busy}>Cancel edit</button>}
        <button type="submit" className={styles.send} disabled={busy}>{busy ? "Sending" : editing ? "Save change" : "Send reply"}</button>
      </div>
      <p className={styles.hint}>Files can be JPG, PNG, WebP or PDF, up to 8 MB each.</p>
    </form>
  );
}
