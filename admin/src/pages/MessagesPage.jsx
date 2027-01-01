import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faPaperclip, faPaperPlane, faPen, faPlus, faTrash, faXmark } from "@fortawesome/free-solid-svg-icons";
import { usePermissions } from "../hooks/usePermissions.js";
import { PROOF_ACCEPT, PROOF_MAX_FILES, canEditMessage, checkProofBatch, groupThreads, receiptOf } from "@epicmkt/shared";
import { api } from "../api/index.js";
import Button from "../components/Button.jsx";
import Modal from "../components/Modal.jsx";
import Tabs from "../components/Tabs.jsx";
import Ticks from "../components/Ticks.jsx";
import { useToast } from "../components/Toast.jsx";
import { stamp, stampClock } from "../lib/time.js";
import { CONVERSATION_FILTERS } from "../lib/conversations.js";
import NewConversation from "./messages/NewConversation.jsx";
import { useNow } from "@epicmkt/ui";
import { setReadOnOpen, useReadOnOpen } from "../lib/readOnOpen.js";


const clock = stampClock;
const TYPE = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP" };
const size = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
export const MESSAGES_KEY = ["admin-messages"];
export const UNREAD_KEY = ["admin-unread-messages"];
export const RESOLVED_KEY = ["admin-resolved-conversations"];
const CONVERSATIONS_KEY = [...MESSAGES_KEY, "conversations"];
const CONVERSATION_PAGE = 30;
const NO_COUNTS = { all: 0, unread: 0, waiting: 0, resolved: 0 };

function Files({ files }) {
  const toast = useToast();
  if (!files?.length) return null;
  const open = async (file) => {
    try {
      window.open(await api.openMessageFile(file.path), "_blank", "noopener,noreferrer");
    } catch (failure) {
      toast.push({ message: failure.message, tone: "error" });
    }
  };
  return (
    <ul className="msg-files" aria-label="Attachments">
      {files.map((f) => (
        <li key={f.id}>
          <span>{f.name} · {TYPE[f.mime] ?? "File"} · {size(f.size)}</span>
          <Button size="sm" onClick={() => open(f)} aria-label={`Open ${f.name}`}>Open</Button>
        </li>
      ))}
    </ul>
  );
}

function Composer({ threads, busy, onSend, editing, onSaveEdit, onCancelEdit, initialText = "" }) {
  const { can, why } = usePermissions();
  const [target, setTarget] = useState("");
  const [body, setBody] = useState(initialText);
  const [needsReply, setNeedsReply] = useState(false);
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const picker = useRef(null);
  const area = useRef(null);

  // Editing puts the sent text back in the box; Send then updates that message.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing || wasEditing.current) setBody(editing?.body ?? "");
    wasEditing.current = Boolean(editing);
    setError("");
    if (editing) area.current?.focus();
  }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastId = threads[0]?.id ?? "";
  const valid = target === "new" || threads.some((t) => t.id === target);
  const active = valid ? target : lastId || "new";
  const thread = threads.find((t) => t.id === active) ?? null;

  useEffect(() => {
    const node = area.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 160)}px`;
  }, [body]);

  const pick = (event) => {
    const next = [...files, ...Array.from(event.target.files ?? [])];
    event.target.value = "";
    const check = checkProofBatch(next);
    if (check.error) return setError(check.error === "attachments_limit" ? "You can attach up to 3 files." : check.error === "file_too_large" ? `${check.file} is over 8 MB.` : `${check.file} must be a JPG, PNG, WebP or PDF.`);
    setError("");
    setFiles(next);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!body.trim() && (editing || !files.length)) return setError("Write a message or attach a file.");
    setError("");
    try {
      if (editing) {
        await onSaveEdit({ id: editing.id, body: body.trim() });
        return setBody("");
      }
      await onSend({ thread, body: body.trim(), needsReply, files });
      setBody("");
      setFiles([]);
      setNeedsReply(false);
    } catch (failure) {
      setError(failure.message);
    }
  };

  const onKey = (event) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit(event);
  };

  if (!can("messages.send")) return <p className="muted msg-composer__locked">{why("messages.send")}</p>;

  return (
    <form className="msg-composer" onSubmit={submit} noValidate>
      {editing ? (
        <div className="msg-composer__top">
          <p className="msg-composer__editing" role="status">Editing your message. Send saves the change.</p>
          <Button size="sm" onClick={onCancelEdit}>Cancel edit</Button>
        </div>
      ) : (
        <div className="msg-composer__top">
          <label className="msg-composer__target">
            <span>Sending to</span>
            <select value={active} onChange={(event) => setTarget(event.target.value)}>
              {threads.map((t) => <option key={t.id} value={t.id}>Reply: {t.subject}</option>)}
              <option value="new">New message</option>
            </select>
          </label>
          <label className="msg-composer__check">
            <input type="checkbox" checked={needsReply} onChange={(event) => setNeedsReply(event.target.checked)} />
            Ask the seller to reply
          </label>
        </div>
      )}
      {files.length && !editing ? (
        <div className="msg-composer__files">
          {files.map((f, index) => (
            <span key={`${f.name}-${index}`} className="msg-chip">
              {f.name}
              <button type="button" onClick={() => setFiles(files.filter((_, i) => i !== index))} aria-label={`Remove ${f.name}`}>
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="msg-composer__row">
        <input ref={picker} type="file" accept={PROOF_ACCEPT} multiple hidden onChange={pick} aria-label="Attach files" />
        <button type="button" className="msg-composer__attach" onClick={() => picker.current?.click()} disabled={busy || Boolean(editing) || files.length >= PROOF_MAX_FILES} aria-label="Attach a file" title="Attach a file">
          <FontAwesomeIcon icon={faPaperclip} />
        </button>
        <textarea ref={area} className="msg-composer__input" value={body} rows={1} maxLength={4000} placeholder="Write a message" aria-label={thread ? "Reply" : "Message"} onChange={(event) => setBody(event.target.value)} onKeyDown={onKey} />
        <button type="submit" className="msg-composer__send" disabled={busy} aria-label={busy ? "Sending" : "Send"}>
          <FontAwesomeIcon icon={faPaperPlane} />
          <span>{busy ? "Sending" : "Send"}</span>
        </button>
      </div>
      {error ? <p className="modal__error" role="alert">{error}</p> : null}
    </form>
  );
}

function Bubble({ m, onDelete, canDelete, onEdit, canEdit, focused, arrival, onRead }) {
  const mine = m.sender === "admin";
  const unread = m.sender === "seller" && !m.adminReadAt;
  const ref = useRef(null);
  // Arriving from the bell: bring this message into view and move focus to it so a screen reader reads it.
  useEffect(() => {
    if (!focused) return;
    ref.current?.scrollIntoView({ block: "center" });
    ref.current?.focus({ preventScroll: true });
  }, [focused, arrival]); // arrival changes when the same bell link is followed again
  return (
    <li ref={ref} tabIndex={focused ? -1 : undefined} className="msg-bubble" data-mine={mine} data-unread={unread} data-focused={focused || undefined} data-testid="thread-message" data-sender={m.sender} style={{ marginInlineStart: mine ? undefined : `${Math.min(m.depth, 4) * 0.75}rem` }}>
      <div className="msg-bubble__who">
        <strong>{mine ? "EpicMKT" : m.businessName}</strong>
        <time dateTime={m.createdAt} title={stamp(m.createdAt)}>{clock(m.createdAt)}</time>
        {m.editedAt ? <span className="msg-edited" title={stamp(m.editedAt)}>edited</span> : null}
        {mine ? <Ticks state={receiptOf(m)} /> : unread ? <span className="status-pill">New</span> : null}
        {unread ? <button type="button" className="msg-read" onClick={() => onRead(m)}>Mark as read</button> : null}
        {canEdit ? (
          <button type="button" className="msg-icon" onClick={() => onEdit(m)} aria-label="Edit message" title="Edit message (within 5 minutes of sending)">
            <FontAwesomeIcon icon={faPen} />
          </button>
        ) : null}
        {canDelete ? (
          <button type="button" className="msg-icon msg-icon--danger" onClick={() => onDelete(m)} aria-label="Delete message" title="Delete message">
            <FontAwesomeIcon icon={faTrash} />
          </button>
        ) : null}
      </div>
      <p className="msg-bubble__body">{m.body}</p>
      <Files files={m.attachments} />
      {mine && m.needsReply ? <span className="status-pill msg-bubble__ask">Reply requested</span> : null}
    </li>
  );
}

function DeleteDialog({ target, busy, error, onConfirm, onCancel }) {
  return (
    <Modal title={target.title} onClose={busy ? () => {} : onCancel}>
      <div className="modal__form">
        <p className="modal__summary">{target.summary}</p>
        {error ? <p className="modal__error" role="alert">{error}</p> : null}
        <div className="modal__footer">
          <Button onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant="primary" className="admin-button--danger" onClick={onConfirm} disabled={busy}>{busy ? "Deleting" : "Delete"}</Button>
        </div>
      </div>
    </Modal>
  );
}

export default function MessagesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { can } = usePermissions();
  const [params, setParams] = useSearchParams();
  const selected = params.get("business");
  const focusId = params.get("message");
  const { key: arrival } = useLocation();
  const readOnOpen = useReadOnOpen();
  const [pending, setPending] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null);
  const now = useNow(); // hides the Edit button once the 5 minutes are over
  const streamEnd = useRef(null);
  const canDelete = can("messages.delete");
  const canSend = can("messages.send");

  // The conversation list is paged, filtered and searched on the server (30 at a time), and its unread counts come from the
  // same SQL rule as the sidebar badge. The messages themselves are loaded only for the open conversation.
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const list = useInfiniteQuery({
    queryKey: [...CONVERSATIONS_KEY, filter, term],
    queryFn: ({ pageParam }) => api.listConversations({ page: pageParam, pageSize: CONVERSATION_PAGE, filter, search: term }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (all.length * CONVERSATION_PAGE < last.total ? all.length : undefined),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
  const { isLoading, isError, refetch } = list;
  const shown = useMemo(() => (list.data?.pages ?? []).flatMap((p) => p.rows), [list.data]);
  const counts = list.data?.pages[0]?.counts ?? NO_COUNTS;

  const thread = useQuery({
    queryKey: [...MESSAGES_KEY, "business", selected],
    queryFn: () => api.listMessages({ businessId: selected }),
    enabled: Boolean(selected),
    refetchInterval: 30_000,
  });
  const data = thread.data ?? [];

  const { data: resolvedIds = [] } = useQuery({ queryKey: RESOLVED_KEY, queryFn: () => api.listResolvedConversations(), refetchInterval: 30_000 });
  const resolved = useMemo(() => new Set(resolvedIds), [resolvedIds]);

  const started = useMemo(() => {
    if (!selected || data.length === 0) return null;
    const threads = groupThreads(data);
    return {
      id: selected, name: data[0].businessName, sellerId: data[0].sellerId, messages: data, threads,
      unread: data.filter((m) => m.sender === "seller" && !m.adminReadAt).length,
      last: threads[0]?.last, waiting: threads.some((t) => t.needsReply && t.last.sender === "admin"),
    };
  }, [selected, data]);
  // A link from another page (Renewals, Demand) can open a business that has no messages yet, so its name is looked up.
  const picked = draft && draft.id === selected ? draft : null;
  const unwritten = useQuery({
    queryKey: ["admin-business", selected],
    queryFn: () => api.getBusinessDetail(selected),
    enabled: Boolean(selected) && !picked && thread.isSuccess && data.length === 0,
    retry: false,
  });
  const fresh = picked ?? (unwritten.data ? { id: selected, name: unwritten.data.business.name, sellerId: unwritten.data.business.seller_id } : null);
  const current = started ?? (fresh ? { ...fresh, messages: [], threads: [], unread: 0, last: null, waiting: false } : null);
  const isResolved = !!current && resolved.has(current.id);
  const flow = useMemo(() => (current ? [...current.threads].reverse() : []), [current]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
    queryClient.invalidateQueries({ queryKey: UNREAD_KEY });
    queryClient.invalidateQueries({ queryKey: RESOLVED_KEY });
  };

  useEffect(() => { api.ackMessagesDelivered().then(refresh).catch(() => {}); }, [shown.length, data.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const unreadHere = current?.unread ?? 0;
  useEffect(() => {
    if (readOnOpen && current && unreadHere) api.markMessagesRead({ businessId: current.id }).then(refresh).catch(() => {});
  }, [readOnOpen, current?.id, unreadHere]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!focusId) streamEnd.current?.scrollIntoView?.({ block: "end" }); }, [current?.id, data.length, focusId]);

  const markRead = useMutation({
    mutationFn: (what) => api.markMessagesRead(what),
    onSuccess: refresh,
    onError: (failure) => toast.push({ message: failure.message, tone: "error" }),
  });

  const send = useMutation({
    mutationFn: (input) => api.sendMessage(input),
    onSuccess: () => { toast.push({ message: "Sent" }); refresh(); },
  });

  const edit = useMutation({
    mutationFn: (input) => api.editMessage(input),
    onSuccess: () => { setEditing(null); toast.push({ message: "Message updated" }); refresh(); },
  });

  const resolve = useMutation({
    mutationFn: ({ businessId, resolved: next }) => api.setConversationResolved({ businessId, resolved: next }),
    onSuccess: (_, { resolved: next }) => {
      toast.push({ message: next ? "Marked resolved" : "Reopened" });
      queryClient.invalidateQueries({ queryKey: RESOLVED_KEY });
    },
    onError: (failure) => toast.push({ message: failure.message, tone: "error" }),
  });

  useEffect(() => setEditing(null), [selected]);

  const pick = (business) => {
    setPicking(false);
    setDraft(business);
    setParams({ business: business.id });
  };

  const remove = useMutation({
    mutationFn: (target) => (target.kind === "message" ? api.deleteMessage(target.id) : api.deleteConversation({ businessId: target.businessId })),
    onSuccess: (_, target) => {
      toast.push({ message: target.kind === "message" ? "Message deleted" : "Conversation deleted" });
      if (target.kind === "conversation" && target.businessId === selected) setParams({});
      setPending(null);
      refresh();
    },
  });

  const askMessage = (m) => setPending({ kind: "message", id: m.id, title: "Delete this message?", summary: "It is removed from the admin app. The seller keeps their copy." });
  const askConversation = (b) => { const count = b.messages?.length ?? b.messageCount ?? 0; setPending({ kind: "conversation", businessId: b.id, title: `Delete the conversation with ${b.name}?`, summary: `All ${count} ${count === 1 ? "message" : "messages"} are removed from the admin app. The seller keeps their copy.` }); };

  return (
    <div className="msg-layout" data-view={selected ? "thread" : "list"}>
      <section className="msg-list" aria-label="Conversations">
        <header className="msg-pane__head">
          <h2 className="heading-sm">Conversations</h2>
          {canSend ? (
            <Button size="sm" className="msg-pane__action" onClick={() => setPicking(true)}>
              <FontAwesomeIcon icon={faPlus} />
              <span>New</span>
            </Button>
          ) : null}
        </header>
        <div className="msg-list__tools">
          <input type="search" className="msg-list__search" value={search} placeholder="Search name, seller ID or text" aria-label="Search conversations" onChange={(event) => setSearch(event.target.value)} />
          <label className="msg-list__auto">
            <input type="checkbox" checked={readOnOpen} onChange={(event) => setReadOnOpen(event.target.checked)} />
            Mark as read when I open a message
          </label>
          <Tabs tabs={CONVERSATION_FILTERS} value={filter} onChange={setFilter} counts={counts} label="Filter conversations" idPrefix="msg" />
        </div>
        <div className="msg-list__scroll" id="msg-panel" role="tabpanel" aria-labelledby={`msg-tab-${filter}`}>
          {isLoading ? <p role="status" className="msg-empty">Loading</p> : null}
          {isError ? <p role="alert" className="msg-empty">Could not load messages. <Button size="sm" onClick={() => refetch()}>Try again</Button></p> : null}
          {!isLoading && !isError && shown.length === 0 && !term && filter === "all" ? (
            <p className="msg-empty" data-testid="empty">No conversations yet. Select businesses on the Businesses page and choose Message to start one.</p>
          ) : null}
          {!isLoading && !isError && shown.length === 0 && (term || filter !== "all") ? <p className="msg-empty" data-testid="no-match">No conversations match.</p> : null}
          <ul>
            {shown.map((b) => (
              <li key={b.id} className="msg-list__row" data-active={b.id === selected}>
                <button type="button" className="msg-list__item" data-active={b.id === selected} data-testid="conversation-row" onClick={() => setParams({ business: b.id })}>
                  <span className="msg-avatar" aria-hidden="true">{initials(b.name)}</span>
                  <span className="msg-list__body">
                    <span className="msg-list__top">
                      <span className="msg-list__name">{b.name}</span>
                      <time className="msg-list__time" dateTime={b.lastAt}>{b.lastAt ? stamp(b.lastAt) : ""}</time>
                    </span>
                    <span className="msg-list__sub">{b.lastSubject}</span>
                    {b.resolved ? <span className="status-pill msg-list__wait">Resolved</span> : b.waiting && !b.unread ? <span className="status-pill msg-list__wait">Waiting for reply</span> : null}
                  </span>
                  {b.unread ? <span className="msg-badge" title={`${b.unread} unread`}>{b.unread}<span className="sr-only"> unread</span></span> : null}
                </button>
                {canDelete ? (
                  <button type="button" className="msg-icon msg-icon--danger msg-list__delete" onClick={() => askConversation(b)} aria-label={`Delete conversation with ${b.name}`} title="Delete conversation">
                    <FontAwesomeIcon icon={faTrash} />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {list.hasNextPage ? (
            <p className="msg-empty"><Button size="sm" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>{list.isFetchingNextPage ? "Loading" : `Load older conversations (${shown.length} of ${list.data.pages[0].total})`}</Button></p>
          ) : null}
        </div>
      </section>

      <section className="msg-thread" aria-label="Messages">
        {!selected ? (
          <p className="msg-empty msg-empty--center">Choose a conversation.</p>
        ) : thread.isError ? (
          <p role="alert" className="msg-empty msg-empty--center">Could not load this conversation. <Button size="sm" onClick={() => thread.refetch()}>Try again</Button></p>
        ) : !current ? (
          <p role="status" className="msg-empty msg-empty--center">{thread.isLoading ? "Loading" : "No messages in this conversation."}</p>
        ) : (
          <>
            <header className="msg-pane__head msg-thread__head">
              <Button size="sm" className="msg-thread__back" onClick={() => setParams({})} aria-label="Back to conversations"><FontAwesomeIcon icon={faChevronLeft} /></Button>
              <span className="msg-avatar msg-avatar--lg" aria-hidden="true">{initials(current.name)}</span>
              <div className="msg-thread__who">
                <h2 className="heading-sm">{current.name}</h2>
                <span className="muted">{current.sellerId}</span>
              </div>
              {current.unread ? (
                <Button size="sm" className="msg-thread__read" disabled={markRead.isPending} onClick={() => markRead.mutate({ businessId: current.id })}>Mark all read</Button>
              ) : null}
              {canSend && current.messages.length ? (
                <Button size="sm" className="msg-thread__resolve" disabled={resolve.isPending} onClick={() => resolve.mutate({ businessId: current.id, resolved: !isResolved })}>
                  {isResolved ? "Reopen" : "Mark resolved"}
                </Button>
              ) : null}
              {canDelete && current.messages.length ? (
                <Button size="sm" className="msg-thread__delete" onClick={() => askConversation(current)} aria-label="Delete conversation">
                  <FontAwesomeIcon icon={faTrash} />
                  <span>Delete conversation</span>
                </Button>
              ) : null}
            </header>
            <div className="msg-stream">
              {flow.map((t) => (
                <article key={t.id} className="msg-topic" data-testid="thread">
                  <h3 className="msg-topic__title heading-flow">{t.subject}</h3>
                  <ul className="msg-bubbles">{t.messages.map((m) => <Bubble key={m.id} m={m} canDelete={canDelete} onDelete={askMessage} focused={m.id === focusId} arrival={arrival} onRead={(msg) => markRead.mutate({ ids: [msg.id] })} canEdit={canSend && canEditMessage(m, "admin", now)} onEdit={setEditing} />)}</ul>
                </article>
              ))}
              <div ref={streamEnd} />
            </div>
            <Composer
              key={current.id}
              initialText={params.get("draft") ?? ""}
              threads={current.threads}
              busy={send.isPending || edit.isPending}
              editing={editing}
              onSaveEdit={(input) => edit.mutateAsync(input)}
              onCancelEdit={() => setEditing(null)}
              onSend={({ thread, ...input }) => (thread
                ? send.mutateAsync({ parentId: thread.last.id, ...input })
                : send.mutateAsync({ businessId: current.id, subject: null, ...input }))}
            />
          </>
        )}
      </section>

      {picking ? <NewConversation onPick={pick} onClose={() => setPicking(false)} /> : null}

      {pending ? (
        <DeleteDialog target={pending} busy={remove.isPending} error={remove.isError ? remove.error.message : ""} onConfirm={() => remove.mutate(pending)} onCancel={() => { remove.reset(); setPending(null); }} />
      ) : null}
    </div>
  );
}
