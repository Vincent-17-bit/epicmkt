import { describe, expect, it, vi } from "vitest";

vi.mock("./_lib/supabase.js", () => ({ configured: () => true, rpc: vi.fn() }));

import handler from "./image-search.js";
import { rpc } from "./_lib/supabase.js";

const vec = () => new Array(512).fill(1);
const post = (body) => new Request("https://x.test/api/image-search", { method: "POST", body: JSON.stringify(body) });
const names = () => rpc.mock.calls.map(([name]) => name);
const rows = [{ item_id: "a", similarity: 0.8 }, { item_id: "b", similarity: 0.79 }];
const hints = { queryTags: ["shoe"], items: [{ id: "b", colors: ["red"], tags: ["shoe"] }] };

describe("one-call ranked search", () => {
  it("searches and ranks in one database call and applies the hints", async () => {
    rpc.mockResolvedValueOnce({ rows, hints });
    const body = await (await handler(post({ embedding: vec(), colors: ["red"] }))).json();
    expect(names()).toEqual(["search_items_by_image_ranked"]);
    expect(body.results.map((r) => r.id)).toEqual(["b", "a"]);
  });
  it("returns no results for an empty answer", async () => {
    rpc.mockReset();
    rpc.mockResolvedValueOnce({ rows: [], hints: { queryTags: [], items: [] } });
    expect((await (await handler(post({ embedding: vec() }))).json()).results).toEqual([]);
  });
  it("uses the two separate calls when crops are sent", async () => {
    rpc.mockReset();
    rpc.mockResolvedValue([]);
    await handler(post({ embedding: vec(), crops: [vec()] }));
    expect(names()).toEqual(["search_items_by_image", "search_items_by_image"]);
  });
  it("falls back to the two calls when the function is not in the database yet, and stops asking", async () => {
    rpc.mockReset();
    rpc.mockRejectedValueOnce(new Error("supabase_404"));
    rpc.mockResolvedValueOnce(rows).mockResolvedValueOnce(hints);
    const body = await (await handler(post({ embedding: vec(), colors: ["red"] }))).json();
    expect(names()).toEqual(["search_items_by_image_ranked", "search_items_by_image", "image_search_hints"]);
    expect(body.results.map((r) => r.id)).toEqual(["b", "a"]);
    rpc.mockClear();
    rpc.mockResolvedValueOnce(rows).mockResolvedValueOnce(hints);
    await handler(post({ embedding: vec() }));
    expect(names()).toEqual(["search_items_by_image", "image_search_hints"]);
  });
});
