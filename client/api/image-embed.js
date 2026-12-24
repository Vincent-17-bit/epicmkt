import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { allow } from "./_lib/redis.js";
import { MAX_PACKED, PACKED_TYPE, decodeViews, embedViews, loadServerModel, queryFrom, readBody, splitViews, unpackViews } from "./_lib/embedServer.js";
import { runSearch, timingHeader } from "./_lib/imageSearchCore.js";
import { configured } from "./_lib/supabase.js";

export const config = { maxDuration: 30 };

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "_model");

export const LIMIT = 10;
export const WINDOW_SEC = 60;

export const visitorKey = (req, now = Date.now()) => {
  const header = req.headers?.["x-forwarded-for"] ?? req.headers?.["x-real-ip"] ?? "";
  const ip = String(Array.isArray(header) ? header[0] : header).split(",")[0].trim() || "unknown";
  return `embed:rl:${createHash("sha256").update(ip).digest("hex").slice(0, 24)}:${Math.floor(now / (WINDOW_SEC * 1000))}`;
};

const send = (res, status, body, timing) => {
  res.statusCode = status;
  if (timing) res.setHeader("Server-Timing", timing);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body));
};

export function createHandler({ ready = () => loadServerModel({ root }), permit = allow, decode = decodeViews, search = runSearch } = {}) {
  return async function handler(req, res) {
    if (req.method !== "POST") return send(res, 405, { error: "method_not_allowed" });
    const t0 = performance.now();
    if (!(await permit(visitorKey(req), LIMIT, WINDOW_SEC))) return send(res, 429, { error: "rate_limited" });
    const t1 = performance.now();
    const packed = String(req.headers?.["content-type"] ?? "").startsWith(PACKED_TYPE);
    const body = await readBody(req, packed ? MAX_PACKED : undefined).catch(() => null);
    let views;
    try {
      views = packed ? await decode(unpackViews(body) ?? []) : splitViews(body);
    } catch {
      views = null;
    }
    if (!views?.length) return send(res, 400, { error: "bad_request" });
    const t2 = performance.now();
    try {
      const embeddings = await embedViews(views, ready());
      const t3 = performance.now();
      const base = `limit;dur=${(t1 - t0).toFixed(0)}, decode;dur=${(t2 - t1).toFixed(0)}, model;dur=${(t3 - t2).toFixed(0)}`;
      const params = new URL(req.url ?? "/", "http://local").searchParams;
      const query = configured() ? queryFrom(embeddings, params.get("find")) : null;
      if (!query) return send(res, 200, { embeddings }, base);
      try {
        const limit = Math.min(Math.max(Number.parseInt(params.get("limit"), 10) || 48, 1), 100);
        const colors = String(params.get("colors") ?? "").split(",").filter(Boolean);
        const found = await search({ ...query, limit, colors });
        return send(res, 200, { embeddings, results: found.results }, `${base}, ${timingHeader(found.timing)}`);
      } catch {
        return send(res, 200, { embeddings }, base);
      }
    } catch {
      return send(res, 503, { error: "model_unavailable" });
    }
  };
}

export default createHandler();
