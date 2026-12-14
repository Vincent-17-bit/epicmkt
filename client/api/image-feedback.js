import { configured, rpc } from "./_lib/supabase.js";

export const config = { runtime: "edge" };

const MAX_BODY = 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENTS = new Set(["shown", "open"]);
const LAYOUTS = new Set(["best", "closest", "chips"]);

const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
  });

export function parseEvent(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { searchId, event, rank, layout, itemId } = body;
  if (typeof searchId !== "string" || !UUID.test(searchId)) return null;
  if (typeof itemId !== "string" || !UUID.test(itemId)) return null;
  if (!EVENTS.has(event) || !LAYOUTS.has(layout)) return null;
  if (!Number.isInteger(rank) || rank < 1 || rank > 200) return null;
  if (event === "shown" && rank !== 1) return null;
  return { p_search_id: searchId.toLowerCase(), p_event: event, p_rank: rank, p_layout: layout, p_item_id: itemId.toLowerCase() };
}

export default async function handler(req) {
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  if (!configured()) return reply({ error: "not_configured" }, 503);
  let text;
  try {
    text = await req.text();
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  if (text.length > MAX_BODY) return reply({ error: "too_large" }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  const args = parseEvent(body);
  if (!args) return reply({ error: "bad_request" }, 400);
  try {
    const recorded = await rpc("record_image_search_event", args, { timeoutMs: 4000 });
    return reply({ recorded: recorded === true });
  } catch {
    return reply({ error: "record_failed" }, 502);
  }
}
