import sharp from "sharp";

export const CAP = 8;
export const NAMES = ["dim", "bright", "rotate"];
const WHITE = { r: 255, g: 255, b: 255 };

export const TRANSFORMS = {
  dim: (input) => sharp(input).rotate().flatten({ background: WHITE }).linear(0.5, 0).png().toBuffer(),
  bright: (input) => sharp(input).rotate().flatten({ background: WHITE }).linear(1.3, 25).png().toBuffer(),
  rotate: (input) => sharp(input).rotate().flatten({ background: WHITE }).rotate(10, { background: WHITE }).png().toBuffer()
};

export const augmentPath = (path, name) => `${path}#aug:${name}`;

export function parseAugPath(path) {
  const at = String(path).indexOf("#aug:");
  return at === -1 ? { base: String(path), aug: null } : { base: path.slice(0, at), aug: path.slice(at + 5) };
}

export async function augment(buffer, name) {
  const fn = TRANSFORMS[name];
  if (!fn) throw new Error(`unknown augmentation ${name}`);
  return fn(buffer);
}

export function planAugmentation({ media, embeddings, cap = CAP, names = NAMES }) {
  const first = new Map();
  for (const m of media) {
    if (m.kind !== "image") continue;
    const prev = first.get(m.item_id);
    const key = [m.sort ?? 0, m.created_at ?? "", m.id ?? ""];
    if (!prev || key < prev.key) first.set(m.item_id, { key, path: m.path });
  }
  const byItem = new Map();
  for (const e of embeddings) {
    const list = byItem.get(e.item_id) ?? [];
    list.push(e);
    byItem.set(e.item_id, list);
  }
  const out = [];
  for (const [itemId, lead] of first) {
    const have = byItem.get(itemId) ?? [];
    const source = have.find((e) => e.image_path === lead.path);
    if (!source) continue;
    const taken = new Set(have.map((e) => e.image_path));
    let room = cap - have.length;
    for (const name of names) {
      if (room <= 0) break;
      const path = augmentPath(lead.path, name);
      if (taken.has(path)) continue;
      out.push({ item_id: itemId, source: lead.path, image_path: path, name, variant_id: source.variant_id ?? null });
      room -= 1;
    }
  }
  return out;
}

export function trimAugmentation({ embeddings, cap = CAP, names = NAMES }) {
  const byItem = new Map();
  for (const e of embeddings) {
    const list = byItem.get(e.item_id) ?? [];
    list.push(e);
    byItem.set(e.item_id, list);
  }
  const drop = [];
  for (const [itemId, list] of byItem) {
    let extra = list.length - cap;
    if (extra <= 0) continue;
    const augmented = list
      .filter((e) => parseAugPath(e.image_path).aug)
      .sort((a, b) => names.indexOf(parseAugPath(b.image_path).aug) - names.indexOf(parseAugPath(a.image_path).aug));
    for (const e of augmented) {
      if (extra <= 0) break;
      drop.push({ item_id: itemId, image_path: e.image_path });
      extra -= 1;
    }
  }
  return drop;
}

export async function addAugmentations({ targets, download, embed, save, model, literal, log = () => {} }) {
  const stats = { saved: 0, failed: 0 };
  const cache = new Map();
  for (const t of targets) {
    try {
      if (!cache.has(t.source)) cache.set(t.source, await download(t.source));
      const vector = await embed(await augment(cache.get(t.source), t.name));
      if (!Array.isArray(vector) || vector.length !== 512 || vector.some((v) => !Number.isFinite(v))) throw new Error("bad vector");
      await save([{ item_id: t.item_id, image_path: t.image_path, model, embedding: literal(vector), variant_id: t.variant_id }]);
      stats.saved += 1;
    } catch (error) {
      stats.failed += 1;
      log(`skip ${t.item_id} ${t.image_path}: ${error.message}`);
    }
    if (cache.size > 20) cache.clear();
  }
  return stats;
}
