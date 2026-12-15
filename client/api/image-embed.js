import path from "node:path";
import { fileURLToPath } from "node:url";
import { embedViews, loadServerModel, readBody, splitViews } from "./_lib/embedServer.js";

export const config = { maxDuration: 30 };

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "_model");

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body));
};

export function createHandler({ ready = () => loadServerModel({ root }) } = {}) {
  return async function handler(req, res) {
    if (req.method !== "POST") return send(res, 405, { error: "method_not_allowed" });
    const body = await readBody(req).catch(() => null);
    const views = splitViews(body);
    if (!views) return send(res, 400, { error: "bad_request" });
    try {
      return send(res, 200, { embeddings: await embedViews(views, ready()) });
    } catch {
      return send(res, 503, { error: "model_unavailable" });
    }
  };
}

export default createHandler();
