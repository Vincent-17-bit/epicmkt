import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPaperclip } from "@fortawesome/free-solid-svg-icons";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PROOF_ACCEPT, PROOF_MAX_FILES, REPLY_MAX, REPLY_MIN, canEditMessage, checkProofBatch, checkReply, groupThreads, receiptOf } from "@epicmkt/shared";
import { formatDateTime } from "@epicmkt/shared/billing";
import * as api from "../../api/index.js";
import { MessageBubble, ReplyBox } from "../../components/MessageParts.jsx";
import { BELL_KEY } from "../../components/Layout.jsx";
import { now } from "../../lib/clock.js";
import { useNow } from "@epicmkt/ui";
import { errorText } from "../../lib/errors.js";
import useMarkRead from "../../lib/useMarkRead.js";
import { useRealtime } from "../../lib/useRealtime.js";
import Intro from "../../components/Intro.jsx";
import ui from "../../styles/ui.module.css";
import styles from "./questions.module.css";

export const STATUS = {
  open: { label: "Open", tone: "tone_warning" },
  replied: { label: "Answered", tone: "tone_ok" },
  resolved: { label: "Closed", tone: "tone_info" },
};

const TYPE_LABEL = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP" };

export const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// Names, types and sizes only. Sellers never download proofs, so there is no link here.
function FileList({ files, onRemove }) {
  if (!files.length) return null;
  return (
    <ul className={styles.files} aria-label="Files">
      {files.map((f, i) => (
        <li key={f.id ?? `${f.name}-${i}`} className={styles.file}>
          <span>{f.name} · {TYPE_LABEL[f.mime ?? f.type] ?? "File"} · {formatSize(f.size)}</span>
          {onRemove && <button type="button" className={`${ui.btn} ${ui.btnGhost}`} onClick={() => onRemove(i)} aria-label={`Remove ${f.name}`}>Remove</button>}
        </li>
      ))}
    </ul>
  );
}

export function ReplyForm({ q, onDone }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const len = text.trim().length;
  const bad = len > REPLY_MAX;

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
    const problem = checkReply(text);
    if (problem) return setError(errorText({ code: problem }));
    setBusy(true);
    try {
      if (files.length) await api.uploadProofs(q.id, files);
      await api.replyFlag(q.id, text.trim());
      setText("");
      setFiles([]);
      await onDone();
    } catch (err) {
      setError(`${errorText(err)}${err.file ? ` (${err.file})` : ""}`);
      // A rejected file means nothing was kept on our side: start the file choice again.
      if (["type_not_allowed", "type_mismatch", "file_too_large", "pdf_encrypted", "pdf_active_content", "file_not_uploaded", "file_empty"].includes(err.code)) setFiles([]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} noValidate className={ui.field}>
      <label className={ui.label} htmlFor={`reply-${q.id}`}>Your reply</label>
      <textarea
        id={`reply-${q.id}`} className={ui.input} value={text} onChange={(e) => setText(e.target.value)} rows={3}
        aria-invalid={error ? true : undefined} aria-describedby={`count-${q.id}${error ? ` err-${q.id}` : ""}`}
      />
      <span id={`count-${q.id}`} className={styles.count} data-bad={bad} aria-live="polite">{len} / {REPLY_MAX} characters (at least {REPLY_MIN})</span>
      <FileList files={files} onRemove={(i) => setFiles(files.filter((_, k) => k !== i))} />
      {error && <p id={`err-${q.id}`} className={ui.error} role="alert">{error}</p>}
      <div className={styles.bar}>
        <input ref={input} id={`file-${q.id}`} type="file" accept={PROOF_ACCEPT} multiple hidden onChange={pick} />
        <button type="button" className={styles.attach} onClick={() => input.current?.click()} disabled={files.length >= PROOF_MAX_FILES || busy}><FontAwesomeIcon icon={faPaperclip} aria-hidden="true" /> Add proof</button>
        <button type="submit" className={styles.send} disabled={busy}>{busy ? (files.length ? "Checking files" : "Sending") : "Send reply"}</button>
      </div>
      <p className={styles.hint}>Proof can be JPG, PNG, WebP or PDF, up to 8 MB each.</p>
    </form>
  );
}

// A conversation staff started and asked you to answer. Replies to replies stay in the same thread.
function Conversation({ thread, onSent }) {
  const last = thread.last;
  const [editing, setEditing] = useState(null);
  const now = useNow(); // hides Edit once the 5 minutes are over
  return (
    <li id={`thread-${thread.id}`} className={styles.q} data-testid="conversation" data-needs-reply={thread.needsReply}>
      <div className={styles.meta}>
        <span className={`${ui.pill} ${ui.tone_warning}`}>Conversation</span>
      </div>
      <h2>{thread.subject}</h2>
      <ul className={styles.thread} aria-label="Messages in this conversation">
        {thread.messages.map((m) => <MessageBubble key={m.id} m={m} receipt={receiptOf(m)} onEdit={canEditMessage(m, "seller", now) ? setEditing : undefined} />)}
      </ul>
      <ReplyBox id={thread.id} onSend={async ({ body, files }) => { await api.sendMessage({ parentId: last.id, body, files }); await onSent(); }}
        editing={editing}
        onCancelEdit={() => setEditing(null)}
        onSaveEdit={async (input) => { await api.editMessage(input); setEditing(null); await onSent(); }}
      />
    </li>
  );
}

export default function Questions() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["questions"], queryFn: api.listQuestions });
  const messages = useQuery({ queryKey: ["messages", "conversations"], queryFn: () => api.listMessages({ kinds: null }) });
  const threads = groupThreads(messages.data ?? []).filter((t) => t.needsReply);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["questions"] });
    qc.invalidateQueries({ queryKey: ["messages"] });
    qc.invalidateQueries({ queryKey: BELL_KEY });
  };
  useRealtime(["flags", "flag_attachments", "messages", "message_attachments"], refresh);
  const mark = useMarkRead();

  // Opening a conversation is what turns staff's ticks blue.
  const unreadIds = threads.flatMap((t) => t.messages.filter((m) => m.sender !== "seller" && !m.readAt).map((m) => m.id));
  const unreadKey = unreadIds.join(",");
  useEffect(() => {
    if (unreadIds.length) mark.mutate(unreadIds);
  }, [unreadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={ui.page}>
      <div className={ui.pageHead}>
        <h1>Questions from EpicMKT</h1>
        <Intro>Answer in plain text and attach up to 3 proof files. Staff can open them; you cannot download them again.</Intro>
      </div>
      {threads.length > 0 && (
        <ul className={styles.list} aria-label="Conversations">
          {threads.map((t) => <Conversation key={t.id} thread={t} onSent={refresh} />)}
        </ul>
      )}
      {list.isLoading ? (
        <p role="status">Loading</p>
      ) : list.error ? (
        <p className={ui.error} role="alert">We could not load your questions.</p>
      ) : (list.data ?? []).length === 0 ? (threads.length > 0 ? null : (
        <p className={ui.muted} data-testid="empty">No questions right now.</p>
      )) : (
        <ul className={styles.list} aria-label="Questions">
          {list.data.map((q) => {
            const s = STATUS[q.status] ?? STATUS.open;
            const overdue = q.status === "open" && q.dueAt && new Date(q.dueAt) < now();
            return (
              <li key={q.id} className={styles.q} data-testid="question" data-status={q.status} data-overdue={overdue || undefined}>
                <div className={styles.meta}>
                  <span className={`${ui.pill} ${ui[s.tone]}`}>{s.label}</span>
                  {q.dueAt && <span className={overdue ? styles.overdue : undefined}>{overdue ? "Overdue: " : "Due "}{formatDateTime(q.dueAt)}</span>}
                </div>
                <h2>{q.message}</h2>
                {(q.item || q.faq) && (
                  <p className={styles.about}>
                    About {q.item ? "item" : "FAQ"}:{" "}
                    {q.item ? <Link className={ui.link} to={`/business/items/${q.item.id}`}>{q.item.name}</Link> : <Link className={ui.link} to={`/business/faqs?focus=${q.faq.id}`}>{q.faq.question}</Link>}
                  </p>
                )}
                {q.reply && <div className={styles.reply} data-testid="reply-text">{q.reply}</div>}
                <FileList files={q.attachments} />
                {q.status === "open" && <ReplyForm q={q} onDone={refresh} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
