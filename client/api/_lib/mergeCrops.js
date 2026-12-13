export const CROP_PENALTY = 0.03;

export function mergeCrops(full, crops, { penalty = CROP_PENALTY, floor = 0 } = {}) {
  const best = new Map();
  for (const row of full) best.set(row.id, row);
  for (const list of crops) {
    for (const row of list) {
      const similarity = row.similarity - penalty;
      if (similarity < floor) continue;
      const have = best.get(row.id);
      if (!have || similarity > have.similarity) best.set(row.id, { ...row, similarity });
    }
  }
  return [...best.values()].sort((a, b) => b.similarity - a.similarity);
}
