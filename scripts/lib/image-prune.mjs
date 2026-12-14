import { parseAugPath } from "./image-augment.mjs";

export const MAX_SHARE = 0.5;

export function planPrune({ embeddings, media, maxShare = MAX_SHARE }) {
  const live = new Set();
  for (const m of media) if (m.kind === "image") live.add(`${m.item_id}|${m.path}`);
  const stale = embeddings.filter((e) => !live.has(`${e.item_id}|${parseAugPath(e.image_path).base}`));
  if (!media.length && embeddings.length) return { stale: [], blocked: "no photo records were read, refusing to delete anything" };
  if (embeddings.length && stale.length > embeddings.length * maxShare) return { stale: [], blocked: `${stale.length} of ${embeddings.length} would go, which is too many to be right: nothing deleted` };
  return { stale, blocked: null };
}

export async function runPrune({ embeddings, media, remove, apply }) {
  const plan = planPrune({ embeddings, media });
  if (plan.blocked) return { stale: 0, removed: 0, blocked: plan.blocked };
  if (!apply || !plan.stale.length) return { stale: plan.stale.length, removed: 0, blocked: null };
  let removed = 0;
  for (const row of plan.stale) {
    await remove(row);
    removed += 1;
  }
  return { stale: plan.stale.length, removed, blocked: null };
}
