import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { timeAgo } from "../lib/time.js";

/**
 * One line in the bell. Pressing it opens the whole note in place, with its actions underneath (`children`).
 * `onRead` is given only while the note is unread, and shows the tick.
 */
export default function BellItem({ id, title, preview, full, at, unread, expanded, onToggle, onRead, readLabel, busy, children }) {
  const detailId = `bell-${id}`;
  return (
    <li className={`admin-bell__row${unread ? " is-unread" : ""}${expanded ? " is-open" : ""}`}>
      <div className="admin-bell__line">
        <button type="button" className="admin-bell__item" aria-expanded={expanded} aria-controls={expanded ? detailId : undefined} onClick={onToggle}>
          <span className="admin-bell__dot" aria-hidden="true" />
          <span className="admin-bell__text">
            <span className="admin-bell__who">{title}</span>
            {preview && !expanded ? <span className="admin-bell__preview">{preview}</span> : null}
            {unread ? <span className="sr-only">(unread)</span> : null}
            <span className="admin-bell__time">{timeAgo(at)}</span>
          </span>
        </button>
        {onRead ? (
          <button type="button" className="admin-bell__read" disabled={busy} onClick={onRead} aria-label={readLabel} title="Mark as read">
            <FontAwesomeIcon icon={faCheck} />
          </button>
        ) : null}
      </div>
      {expanded ? (
        <div className="admin-bell__detail" id={detailId}>
          {full ? <p className="admin-bell__body">{full}</p> : null}
          {children}
        </div>
      ) : null}
    </li>
  );
}

/** The actions under an opened seller message: reply right here, or go to the whole conversation. */
export function MessageActions({ who, draft, onDraft, onSend, onOpen, sending, error, canReply, whyNot }) {
  const [replying, setReplying] = useState(Boolean(draft));
  const submit = (event) => {
    event.preventDefault();
    if (draft.trim() && !sending) onSend(draft.trim());
  };
  if (replying) {
    return (
      <form className="admin-bell__reply" onSubmit={submit}>
        <textarea autoFocus rows={2} aria-label={`Reply to ${who}`} placeholder="Write a reply…" value={draft} onChange={(event) => onDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) submit(event); }} />
        {error ? <p className="admin-bell__error" role="alert">{error}</p> : null}
        <div className="admin-bell__actions">
          <button type="submit" className="admin-button primary-button admin-button--sm" disabled={!draft.trim() || sending}>
            <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" /> {sending ? "Sending…" : "Send"}
          </button>
          <button type="button" className="admin-button secondary-button admin-button--sm" onClick={() => { onDraft(""); setReplying(false); }}>Cancel</button>
        </div>
      </form>
    );
  }
  return (
    <div className="admin-bell__actions">
      <button type="button" className="admin-button primary-button admin-button--sm" disabled={!canReply} title={canReply ? undefined : whyNot} onClick={() => setReplying(true)}>Reply</button>
      <button type="button" className="admin-button secondary-button admin-button--sm" onClick={onOpen}>Open in Messages</button>
    </div>
  );
}
