import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBell, faCheckDouble } from "@fortawesome/free-solid-svg-icons";
import { api } from "../api/index.js";
import { useDismiss } from "../hooks/useDismiss.js";
import { describeActivity } from "../lib/activity.js";
import { describeError } from "../lib/systemStatus.js";
import { badgeText } from "../lib/counts.js";
import { bellMessages } from "../lib/bellMessages.js";
import { getReadOnOpen } from "../lib/readOnOpen.js";
import { usePermissions } from "../hooks/usePermissions.js";
import BellItem, { MessageActions } from "./BellItem.jsx";
import { stampLong } from "../lib/time.js";

const COUNT_KEY = ["admin-notifications", "unread"];
const LIST_KEY = ["admin-notifications", "list"];
// Same keys the Messages page and the sidebar use, so all three share one cache.
const MESSAGES_KEY = ["admin-messages"];
const UNREAD_MESSAGES_KEY = ["admin-unread-messages"];

// The bell: a badge with everything unread, and two lists: seller messages and activity. Pressing a row opens the
// whole note inside the dropdown; from there a message can be answered or opened in Messages, and a note can be
// followed to its screen. The tick marks a row read without leaving; replying marks it read too.
export default function NotificationBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const buttonRef = useRef(null);

  const count = useQuery({ queryKey: COUNT_KEY, queryFn: () => api.getUnreadNotificationCount(), refetchInterval: 60_000, retry: false });
  // Only unread notes are listed. A note that has been opened is read, so it leaves the bell.
  const list = useQuery({ queryKey: LIST_KEY, queryFn: () => api.getNotifications({ limit: 50, unreadOnly: true }), refetchInterval: open ? 30_000 : 60_000, retry: false });

  const messageCount = useQuery({ queryKey: UNREAD_MESSAGES_KEY, queryFn: () => api.getUnreadMessages(), refetchInterval: 60_000, retry: false });
  const messageList = useQuery({ queryKey: MESSAGES_KEY, queryFn: () => api.listMessages({ unreadOnly: true, limit: 20 }), refetchInterval: open ? 30_000 : 60_000, retry: false, enabled: open || (messageCount.data ?? 0) > 0 });

  const { can, why } = usePermissions();
  const [expanded, setExpanded] = useState(null); // one opened row at a time
  const [drafts, setDrafts] = useState({}); // unsent replies survive closing the dropdown
  const [sentTo, setSentTo] = useState("");
  const toggle = (key) => { setExpanded((was) => (was === key ? null : key)); reply.reset(); setSentTo(""); };

  const close = useCallback(() => { setOpen(false); setExpanded(null); setSentTo(""); }, []);
  useDismiss(boxRef, open, close, buttonRef);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
  // Optimistic: the note disappears and the badge drops at once; if saving fails, both come back.
  const mark = useMutation({
    mutationFn: (ids) => api.markNotificationsRead(ids),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ["admin-notifications"] });
      const previousList = queryClient.getQueryData(LIST_KEY);
      const previousCount = queryClient.getQueryData(COUNT_KEY);
      const all = !Array.isArray(ids);
      const removed = (previousList ?? []).filter((row) => all || ids.includes(row.id)).length;
      queryClient.setQueryData(LIST_KEY, (rows) => (rows ?? []).filter((row) => !all && !ids.includes(row.id)));
      queryClient.setQueryData(COUNT_KEY, (n) => (all ? 0 : Math.max(0, (n ?? 0) - removed)));
      return { previousList, previousCount };
    },
    onError: (_error, _ids, context) => {
      queryClient.setQueryData(LIST_KEY, context?.previousList);
      queryClient.setQueryData(COUNT_KEY, context?.previousCount);
    },
    onSettled: refresh,
  });

  // Messages: mark by id. The row leaves the bell and the badge drops at once; if saving fails both come back.
  const markMessages = useMutation({
    mutationFn: (ids) => api.markMessagesRead({ ids }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: MESSAGES_KEY });
      const previousMessages = queryClient.getQueryData(MESSAGES_KEY);
      const previousCount = queryClient.getQueryData(UNREAD_MESSAGES_KEY);
      const at = new Date().toISOString();
      const hit = (previousMessages ?? []).filter((m) => ids.includes(m.id) && m.sender === "seller" && !m.adminReadAt).length;
      queryClient.setQueryData(MESSAGES_KEY, (rows) => (rows ?? []).map((m) => (ids.includes(m.id) ? { ...m, adminReadAt: m.adminReadAt ?? at } : m)));
      queryClient.setQueryData(UNREAD_MESSAGES_KEY, (n) => Math.max(0, (n ?? 0) - hit));
      return { previousMessages, previousCount };
    },
    onError: (_error, _ids, context) => {
      queryClient.setQueryData(MESSAGES_KEY, context?.previousMessages);
      queryClient.setQueryData(UNREAD_MESSAGES_KEY, context?.previousCount);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
      queryClient.invalidateQueries({ queryKey: UNREAD_MESSAGES_KEY });
    },
  });

  const reply = useMutation({
    mutationFn: ({ item, body }) => api.sendMessage({ parentId: item.id, body }),
    onSuccess: (_result, { item }) => {
      setDrafts(({ [item.id]: _sent, ...rest }) => rest);
      setExpanded(null);
      setSentTo(item.who);
      markMessages.mutate([item.id]); // answering it means it has been read
    },
  });

  const unreadNotes = count.data ?? 0;
  const unreadMessages = messageCount.data ?? 0;
  const unread = unreadNotes + unreadMessages;
  const badge = badgeText(unread);
  const rows = list.data ?? [];
  const messageRows = bellMessages(messageList.data);
  const nothing = rows.length === 0 && messageRows.length === 0;
  const loading = list.isLoading || (open && messageList.isLoading && unreadMessages > 0);
  const busy = mark.isPending || markMessages.isPending;
  const messagesFailed = messageCount.isError || messageList.isError;

  const markAll = () => {
    if (unreadNotes > 0) mark.mutate(undefined);
    const ids = (messageList.data ?? []).filter((m) => m.sender === "seller" && !m.adminReadAt).map((m) => m.id);
    if (ids.length > 0) markMessages.mutate(ids);
  };

  // Opening the screen a note is about also reads it, however the admin got there.
  const { pathname } = useLocation();
  useEffect(() => {
    const seen = (list.data ?? []).filter((row) => describeActivity(row).to === pathname).map((row) => row.id);
    if (seen.length > 0) mark.mutate(seen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, list.data]);

  const openMessage = (item) => {
    if (getReadOnOpen()) markMessages.mutate([item.id]);
    close();
    navigate(item.to);
    buttonRef.current?.focus({ preventScroll: true });
  };

  const openRow = (row) => {
    const { to } = describeActivity(row);
    mark.mutate([row.id]);
    close();
    if (to) navigate(to);
  };

  return (
    <div className="admin-bell" ref={boxRef}>
      <button
        ref={buttonRef}
        type="button"
        className="admin-icon-button admin-bell__button"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <FontAwesomeIcon icon={faBell} />
        {badge ? <span className="admin-bell__badge" aria-hidden="true">{badge}</span> : null}
      </button>

      {open ? (
        <div className="admin-bell__panel" role="region" aria-label="Notifications">
          <div className="admin-bell__head">
            <strong>Notifications</strong>
            <button type="button" className="admin-bell__markall" disabled={unread === 0 || busy} onClick={markAll}>
              <FontAwesomeIcon icon={faCheckDouble} /> Mark all read
            </button>
          </div>

          {sentTo ? <p className="admin-bell__sent" role="status">Reply sent to {sentTo}.</p> : null}

          {messagesFailed ? (
            <div className="admin-bell__empty" role="alert">
              <strong>Messages could not be read.</strong>
              <div><button type="button" className="admin-bell__markall" onClick={() => { messageCount.refetch(); messageList.refetch(); }}>Try again</button></div>
            </div>
          ) : null}

          {list.isError ? (
            <div className="admin-bell__empty" role="alert">
              <strong>{describeError(list.error).title}.</strong> {describeError(list.error).cause}
              <div><button type="button" className="admin-bell__markall" onClick={() => list.refetch()}>Try again</button></div>
            </div>
          ) : loading ? (
            <div className="admin-bell__empty">Loading…</div>
          ) : nothing && messagesFailed ? null : nothing ? (
            <div className="admin-bell__empty">You are all caught up. Notes you open are cleared from here. New messages and activity from sellers and applicants show up as they happen.</div>
          ) : (
            <>
              {messageRows.length > 0 ? (
                <section aria-labelledby="bell-messages-heading">
                  <h2 className="admin-bell__section heading-sm" id="bell-messages-heading">Messages <span className="admin-bell__count">{unreadMessages}</span></h2>
                  <ul className="admin-bell__list">
                    {messageRows.map((item) => (
                      <BellItem key={item.id} id={item.id} title={item.who} preview={`${item.subject}: ${item.preview}`} full={`${item.subject}\n${item.body}`} at={item.at} unread
                        expanded={expanded === item.id} onToggle={() => toggle(item.id)} busy={busy} onRead={() => markMessages.mutate([item.id])} readLabel={`Mark message from ${item.who} as read`}>
                        <MessageActions who={item.who} draft={drafts[item.id] ?? ""} onDraft={(text) => setDrafts((all) => ({ ...all, [item.id]: text }))}
                          onSend={(body) => reply.mutate({ item, body })} onOpen={() => openMessage(item)} sending={reply.isPending} error={reply.error?.message} canReply={can("messages.send")} whyNot={why("messages.send")} />
                      </BellItem>
                    ))}
                  </ul>
                </section>
              ) : null}
              {rows.length > 0 ? (
                <section aria-labelledby="bell-activity-heading">
                  <h2 className="admin-bell__section heading-sm" id="bell-activity-heading">Activity <span className="admin-bell__count">{unreadNotes}</span></h2>
                  <ul className="admin-bell__list">
                    {rows.map((row) => {
                      const { text, to } = describeActivity(row);
                      return (
                        <BellItem key={row.id} id={row.id} title={text} at={row.at} unread={!row.read}
                          expanded={expanded === row.id} onToggle={() => toggle(row.id)} busy={busy} onRead={row.read ? undefined : () => mark.mutate([row.id])} readLabel={`Mark as read: ${text}`}>
                          <p className="admin-bell__time">{stampLong(row.at)}</p>
                          {to ? (
                            <div className="admin-bell__actions">
                              <button type="button" className="admin-button primary-button admin-button--sm" onClick={() => openRow(row)}>Open</button>
                            </div>
                          ) : null}
                        </BellItem>
                      );
                    })}
                  </ul>
                </section>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
