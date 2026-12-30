import { EDIT_WINDOW_MS } from "@epicmkt/shared";
import { businessStore } from "./mockBusinesses.js";
import { ApiError } from "./errors.js";
import { countConversations, filterConversations } from "../lib/conversations.js";

// Demo mode only. Same shapes as the live API, kept in memory so the Messages page works without a server.
const latency = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));
const store = { messages: [], seq: 0, seeded: false, resolved: new Set() };
const nowIso = () => new Date().toISOString();

function seed() {
  if (store.seeded) return;
  store.seeded = true;
  const biz = businessStore[0];
  if (!biz) return;
  const t0 = Date.now() - 3_600_000;
  const root = {
    id: "dm-1", businessId: biz.id, businessName: biz.name, sellerId: biz.sellerId, sender: "admin", kind: "general", subject: "Your contact details", body: "Please send us the best phone number to reach you.",
    needsReply: true, threadId: "dm-1", parentId: null, createdAt: new Date(t0).toISOString(), readAt: new Date(t0 + 60_000).toISOString(), deliveredAt: new Date(t0 + 30_000).toISOString(),
    adminDeliveredAt: null, adminReadAt: null, attachments: [],
  };
  const reply = {
    id: "dm-2", businessId: biz.id, businessName: biz.name, sellerId: biz.sellerId, sender: "seller", kind: "general", subject: "Re: Your contact details", body: "0712 345 678, WhatsApp too.",
    needsReply: false, threadId: "dm-1", parentId: "dm-1", createdAt: new Date(t0 + 600_000).toISOString(), readAt: new Date(t0 + 600_000).toISOString(), deliveredAt: new Date(t0 + 600_000).toISOString(),
    adminDeliveredAt: null, adminReadAt: null, attachments: [{ id: "dmf-1", name: "id-card.jpg", mime: "image/jpeg", size: 183000, path: "demo/id-card.jpg" }],
  };
  store.messages.push(root, reply);
}

const copy = (rows) => JSON.parse(JSON.stringify(rows));

export async function uploadMessageFiles(files = []) {
  return files.map((f) => ({ path: `admin/${f.name}`, name: f.name, mime: f.type, size: f.size }));
}

export function addMessage({ business, parentId = null, subject, body, needsReply = false, attachments = [], sender = "admin" }) {
  const parent = parentId ? store.messages.find((m) => m.id === parentId) : null;
  const id = `dm-${++store.seq + 100}`;
  const message = {
    id, businessId: business.id, businessName: business.name, sellerId: business.sellerId, sender, kind: "general",
    subject: parent ? `Re: ${String(parent.subject).replace(/^(Re: )+/, "")}` : subject || "Message from EpicMKT", body, needsReply,
    threadId: parent ? parent.threadId : id, parentId, createdAt: nowIso(), readAt: null, deliveredAt: null, adminDeliveredAt: null, adminReadAt: null,
    editedAt: null, editable: true,
    attachments: attachments.map((a, i) => ({ id: `${id}-f${i}`, name: a.name, mime: a.mime, size: a.size, path: a.path })),
  };
  store.messages.unshift(message);
  if (sender === "seller") store.resolved.delete(business.id);
  return message;
}

// Same shape as the live API: one row per business, newest activity first. The tab and the search are applied with the same
// rules as the server (lib/conversations.js), and unread is counted the way the sidebar badge counts it.
export async function listConversations({ page = 0, pageSize = 30, filter = "all", search = "" } = {}) {
  seed();
  await latency();
  const byBusiness = new Map();
  for (const m of store.messages) {
    if (!byBusiness.has(m.businessId)) byBusiness.set(m.businessId, []);
    byBusiness.get(m.businessId).push(m);
  }
  const all = [...byBusiness.entries()].map(([id, list]) => {
    const sorted = [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const threads = new Map();
    for (const m of list) threads.set(m.threadId ?? m.id, [...(threads.get(m.threadId ?? m.id) ?? []), m]);
    const waiting = [...threads.values()].some((t) => t.some((m) => m.sender === "admin" && m.needsReply) && [...t].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0].sender === "admin");
    return {
      id, name: sorted[0].businessName, sellerId: sorted[0].sellerId, lastAt: sorted[0].createdAt, lastSubject: sorted[0].subject,
      messageCount: list.length, unread: list.filter((m) => m.sender === "seller" && !m.adminReadAt).length, waiting, resolved: store.resolved.has(id),
      messages: list,
    };
  }).sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
  const shown = filterConversations(all, { filter, search, resolved: store.resolved });
  const strip = ({ messages, ...row }) => row;
  return {
    total: shown.length, unreadTotal: all.reduce((n, r) => n + r.unread, 0), counts: countConversations(all, store.resolved, search),
    rows: copy(shown.slice(page * pageSize, (page + 1) * pageSize).map(strip)),
  };
}

export async function listMessages({ businessId = null, unreadOnly = false, limit = 1000 } = {}) {
  seed();
  await latency();
  // The demo seller's device receives staff messages a moment later; show that as the ticks changing.
  const now = nowIso();
  for (const m of store.messages) if (m.sender === "admin" && !m.deliveredAt && Date.parse(now) - Date.parse(m.createdAt) > 2_000) m.deliveredAt = now;
  return copy(store.messages.filter((m) => (!businessId || m.businessId === businessId) && (!unreadOnly || (m.sender === "seller" && !m.adminReadAt))).slice(0, limit));
}

export async function sendMessage({ parentId = null, businessId = null, subject = null, body = "", needsReply = false, files = [] }) {
  seed();
  await latency();
  const parent = parentId ? store.messages.find((m) => m.id === parentId) : null;
  const business = businessStore.find((b) => b.id === (parent?.businessId ?? businessId));
  if (!business) throw new ApiError("not_found", "That business no longer exists.");
  const text = String(body).trim();
  if (!text && !files.length) throw new ApiError("body_required", "Write a message or attach a file.");
  const attachments = await uploadMessageFiles(files);
  const message = addMessage({ business, parentId, subject, body: text || "Sent you a file.", needsReply, attachments });
  return { sent: 1, skipped: 0, ids: [message.id] };
}

export async function editMessage({ id, body }) {
  seed();
  await latency();
  const message = store.messages.find((m) => m.id === id && m.sender === "admin");
  if (!message) throw new ApiError("message_not_found", "That message no longer exists.");
  if (Date.now() - Date.parse(message.createdAt) >= EDIT_WINDOW_MS) throw new ApiError("edit_window_closed", "Messages can only be edited for 5 minutes after sending.");
  const text = String(body).trim();
  if (!text) throw new ApiError("body_required", "Write a message or attach a file.");
  if (text !== message.body) Object.assign(message, { body: text, editedAt: nowIso() });
  return copy(message);
}

export async function markMessagesRead({ businessId = null, ids = null } = {}) {
  seed();
  let n = 0;
  for (const m of store.messages) {
    if (m.sender === "seller" && !m.adminReadAt && (!businessId || m.businessId === businessId) && (!ids || ids.includes(m.id))) { m.adminReadAt = nowIso(); m.adminDeliveredAt ??= m.adminReadAt; n += 1; }
  }
  return n;
}
export async function ackMessagesDelivered() {
  seed();
  let n = 0;
  for (const m of store.messages) if (m.sender === "seller" && !m.adminDeliveredAt) { m.adminDeliveredAt = nowIso(); n += 1; }
  return n;
}
export async function deleteMessage(id) {
  seed();
  await latency();
  const at = store.messages.findIndex((m) => m.id === id);
  if (at < 0) throw new ApiError("message_not_found", "That message no longer exists.");
  store.messages.splice(at, 1);
  return 1;
}
export async function deleteConversation({ businessId, threadId = null }) {
  seed();
  await latency();
  const before = store.messages.length;
  store.messages = store.messages.filter((m) => !(m.businessId === businessId && (!threadId || m.threadId === threadId)));
  const removed = before - store.messages.length;
  if (!removed) throw new ApiError("message_not_found", "That message no longer exists.");
  if (!store.messages.some((m) => m.businessId === businessId)) store.resolved.delete(businessId);
  return removed;
}
export async function listResolvedConversations() {
  seed();
  await latency();
  return [...store.resolved];
}
export async function setConversationResolved({ businessId, resolved }) {
  seed();
  await latency();
  if (!businessId || typeof resolved !== "boolean") throw new ApiError("invalid_input", "Check the form and try again.");
  if (!store.messages.some((m) => m.businessId === businessId)) throw new ApiError("conversation_not_found", "That conversation no longer exists.");
  const was = store.resolved.has(businessId);
  if (resolved) store.resolved.add(businessId);
  else store.resolved.delete(businessId);
  return { resolved, changed: was !== resolved };
}
export async function getUnreadMessages() {
  seed();
  return store.messages.filter((m) => m.sender === "seller" && !m.adminReadAt).length;
}
export async function openMessageFile(path) {
  return `https://files.invalid/${encodeURIComponent(path)}`;
}
