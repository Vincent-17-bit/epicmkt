export const COLORS = ["black", "white", "grey", "red", "orange", "yellow", "green", "blue", "purple", "pink", "brown", "beige"];

export function colorName(r, g, b) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (v < 0.2) return "black";
  if (s < 0.12) return v > 0.85 ? "white" : "grey";
  let h;
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h >= 20 && h < 50 && s < 0.35 && v > 0.7) return "beige";
  if ((h < 40 || h >= 345) && v < 0.55 && s > 0.3) return "brown";
  if (h >= 15 && h < 40 && v < 0.6) return "brown";
  if (h >= 345 || h < 15) return s < 0.45 && v > 0.8 ? "pink" : "red";
  if (h < 40) return "orange";
  if (h < 70) return "yellow";
  if (h < 170) return "green";
  if (h < 260) return "blue";
  if (h < 300) return "purple";
  return "pink";
}

export function dominantColors(rgb, { top = 2, minShare = 0.15, step = 1 } = {}) {
  const counts = new Map();
  let total = 0;
  for (let i = 0; i + 2 < rgb.length; i += 3 * step) {
    const name = colorName(rgb[i], rgb[i + 1], rgb[i + 2]);
    counts.set(name, (counts.get(name) ?? 0) + 1);
    total += 1;
  }
  if (!total) return [];
  const background = (counts.get("white") ?? 0) / total >= 0.5 ? "white" : null;
  const rest = background ? total - counts.get("white") : total;
  if (background && rest / total < 0.05) return ["white"];
  const ranked = [...counts.entries()].filter(([name]) => name !== background).sort((a, b) => b[1] - a[1]);
  return ranked.filter(([, n]) => n / rest >= minShare).slice(0, top).map(([name]) => name);
}
