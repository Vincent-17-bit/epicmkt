// Gives every item with no product type one, where its name maps to exactly one type, and queues the rest for an admin.
//   DATABASE_URL=postgres://... node scripts/product-type-backfill.mjs            dry run (the default): reports, writes nothing
//   DATABASE_URL=postgres://... node scripts/product-type-backfill.mjs --apply    does it
//   --limit N   look at the first N untyped items only (default: all)
//
// Rules
//   * Only items whose product_type_id is NULL are looked at. An item that has any type, "Other" included, is never touched.
//   * A name that clearly maps to one type (suggestProductType, high confidence: one type ahead of every other) sets it. "Other" is
//     never guessed. Anything else goes to item_type_review (migration 0186) as no_match or several_match, with its candidates.
//   * A live item whose new type asks for details it does not have is refused by the publish gate. It stays as it is, untyped and live,
//     and is queued as needs_details, so the script never hides or breaks a live listing.
//   * Idempotent: it only writes where product_type_id is still NULL, and a queue row is never replaced, so a review an admin has
//     resolved or dismissed is not reopened. Run it as often as you like.
//   * Each change is its own savepoint inside one transaction: a failure on one item does not undo the others, and --apply is all-or-
//     nothing on a crash.
import { OTHER_TYPE_ID, suggestProductType } from "../shared/src/productType/suggest.js";

/** Pure: what would happen to these items. items: [{ id, name, brand?, categoryId?, productTypeId? }], types: [{ id, name, categoryIds }]. */
export function planBackfill(items, types) {
  const guessable = types.filter((t) => t.id !== OTHER_TYPE_ID);
  const set = [];
  const queue = [];
  for (const item of items) {
    if (item.productTypeId) continue;
    const s = suggestProductType(item.name ?? "", guessable, { categoryId: item.categoryId ?? "", brand: item.brand ?? "" });
    if (s.confidence === "high" && s.typeId) {
      set.push({ itemId: item.id, typeId: s.typeId });
      continue;
    }
    queue.push({
      itemId: item.id, reason: s.confidence === "none" ? "no_match" : "several_match",
      candidates: s.candidates.filter((c) => c.score > 0 && c.typeId !== OTHER_TYPE_ID).map((c) => c.typeId)
    });
  }
  return { set, queue };
}

/** Runs the plan against a connected pg client. Returns { applied, looked, set, queued, blocked }. */
export async function runBackfill(client, { apply = false, limit = null } = {}) {
  const typeRows = (await client.query(`select id, name, coalesce(category_ids, '{}') as category_ids from public.product_types where active`)).rows;
  const types = typeRows.map((t) => ({ id: t.id, name: t.name, categoryIds: t.category_ids }));
  const rows = (await client.query(
    `select i.id, i.name, i.brand, i.business_id, b.category_id
       from public.items i
       join public.businesses b on b.id = i.business_id
      where i.product_type_id is null and not coalesce(i.removed_by_admin, false)
        and not exists (select 1 from public.item_type_review r where r.item_id = i.id)
      order by i.created_at, i.id
      ${limit ? `limit ${Number(limit) | 0}` : ""}`
  )).rows;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const plan = planBackfill(rows.map((r) => ({ id: r.id, name: r.name, brand: r.brand, categoryId: r.category_id, productTypeId: null })), types);
  const out = { applied: Boolean(apply), looked: rows.length, set: plan.set.length, queued: plan.queue.length, blocked: 0 };
  if (!apply) return out;

  const enqueue = (item, reason, candidates) => client.query(
    `insert into public.item_type_review (item_id, business_id, item_name, reason, candidates) values ($1, $2, $3, $4, $5::jsonb) on conflict (item_id) do nothing`,
    [item.id, item.business_id, item.name, reason, JSON.stringify(candidates)]
  );
  await client.query("begin");
  try {
    out.set = 0;
    out.queued = 0;
    for (const p of plan.set) {
      const item = byId.get(p.itemId);
      await client.query("savepoint one");
      try {
        const r = await client.query(`update public.items set product_type_id = $2 where id = $1 and product_type_id is null`, [p.itemId, p.typeId]);
        out.set += r.rowCount;
        await client.query("release savepoint one");
      } catch (e) {
        await client.query("rollback to savepoint one");
        if (!/publish_blocked|product_type|type_not_allowed/.test(`${e.message} ${e.hint ?? ""}`)) throw e;
        out.blocked += 1;
        await enqueue(item, "needs_details", [p.typeId]);
      }
    }
    for (const p of plan.queue) {
      const r = await enqueue(byId.get(p.itemId), p.reason, p.candidates);
      out.queued += r.rowCount;
    }
    await client.query("commit");
  } catch (e) {
    await client.query("rollback");
    throw e;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const apply = process.argv.includes("--apply");
  const at = process.argv.indexOf("--limit");
  const limit = at > 0 ? Number(process.argv[at + 1]) : null;
  if (!process.env.DATABASE_URL) {
    console.error("Set DATABASE_URL. Add --apply to write; without it this only reports.");
    process.exit(2);
  }
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const r = await runBackfill(client, { apply, limit });
    console.log(JSON.stringify(r));
    if (!apply) console.log("Dry run: nothing was written. Add --apply to do it.");
  } finally {
    await client.end();
  }
}
