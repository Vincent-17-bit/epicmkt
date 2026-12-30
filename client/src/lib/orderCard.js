import logoMark from "../../../ui/src/assets/logo-mark.webp";
// The order as a picture: each product's photo (the chosen option's own, else the item's first) small on the left, its specs on the right.
// Sent as a real image, so the message needs no link. Drawn from the lines' own data, so any new kind of product works without changes here.
const W = 1080;
const PAD = 40;
const THUMB = 164;
const X = PAD + THUMB + 28;
const PER_PAGE = 6;
const INK = "#0b0f14";
const SOFT = "#5b6470";
const BRAND = "#0b0f14"; // the header: the site's black, ruled in its blue
const BLUE = "#38b6ff";
const PRICE = "#0369a1"; // the blue, dark enough to read on white
const RULE = "#e2e8f0";
const font = (size, weight = 400) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

/** Words into at most `max` lines of `width`; the last one ends in … when something is left over. */
export function wrap(text, width, max, measure) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (!line || measure(next) <= width) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  const over = lines.length > max;
  return lines.slice(0, max).map((l, i) => {
    let out = l;
    const cut = over && i === max - 1;
    if (!cut && measure(out) <= width) return out;
    while (out && measure(`${out}…`) > width) out = out.slice(0, -1);
    return `${out.trimEnd()}…`;
  });
}

// A faint "EpicMKT" across the whole card, over photos and words alike.
function watermark(c, height) {
  c.save();
  c.globalAlpha = 0.1;
  c.fillStyle = BLUE;
  c.font = font(28, 700);
  c.textAlign = "center";
  c.translate(W / 2, height / 2);
  c.rotate(-Math.PI / 7);
  const reach = Math.hypot(W, height) / 2 + 200;
  for (let y = -reach, i = 0; y <= reach; y += 130, i += 1) {
    for (let x = -reach + (i % 2) * 120; x <= reach; x += 240) c.fillText("EpicMKT", x, y);
  }
  c.restore();
}

const HEAD = 108;
const BAND = 92; // the line that says what this card is: an order, a question, something shared

// The site's bag mark and a small wordmark, at the right of the header. Returns the width it took.
function brand(c, logo) {
  c.font = font(24, 700);
  const mkt = c.measureText("MKT").width;
  const epic = c.measureText("Epic").width;
  c.textAlign = "left";
  c.fillStyle = "#fff";
  c.fillText("Epic", W - PAD - mkt - epic, 62);
  c.fillStyle = BLUE;
  c.fillText("MKT", W - PAD - mkt, 62);
  const at = W - PAD - mkt - epic - 58;
  if (logo) c.drawImage(logo, at, 29, 48, 48);
  return W - PAD - at;
}

function labelPill(c, label) {
  c.font = font(32, 700);
  const text = wrap(label, W - PAD * 2 - 48, 1, (t) => c.measureText(t).width)[0] ?? "";
  box(c, PAD, HEAD + 22, c.measureText(text).width + 48, 58, 29);
  c.fillStyle = BLUE;
  c.fill();
  c.fillStyle = INK;
  c.fillText(text, PAD + 24, HEAD + 62);
}

// An <img> reads every format the site shows (an SVG drawing too); crossOrigin keeps the canvas exportable.
function loadImage(url) {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    const done = (value) => {
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => done(null), 6000); // the row still draws, with the product's initial in place of the photo
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = url;
  });
}

const box = (c, x, y, w, h, r) => {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
};

// One row's text, measured before drawing so the row is as tall as its specs need.
function layout(c, row) {
  c.font = font(34, 700);
  const name = wrap(row.name, W - X - PAD, 4, (s) => c.measureText(s).width);
  c.font = font(28);
  const specs = (row.specs ?? []).map((s) => {
    const label = `${s.label}  `;
    const used = c.measureText(label).width;
    c.font = font(28, 600);
    const lines = wrap(s.value, Math.max(200, W - X - PAD - used), 6, (t) => c.measureText(t).width);
    c.font = font(28);
    return { label, used, lines };
  });
  const count = specs.reduce((sum, s) => sum + Math.max(1, s.lines.length), 0);
  return { name, specs, height: Math.max(THUMB, name.length * 40 + count * 36 + 56) + 40 };
}

function drawRow(c, row, at, image, y) {
  const top = y + 20;
  box(c, PAD, top, THUMB, THUMB, 18);
  c.fillStyle = "#f4f7fa";
  c.fill();
  if (image) {
    // The whole product is shown, never cropped.
    const wide = image.naturalWidth || THUMB; // a drawing with no size of its own is square
    const tall = image.naturalHeight || THUMB;
    const scale = Math.min(THUMB / wide, THUMB / tall);
    const w = wide * scale;
    const h = tall * scale;
    c.save();
    c.clip();
    c.drawImage(image, PAD + (THUMB - w) / 2, top + (THUMB - h) / 2, w, h);
    c.restore();
  } else {
    c.fillStyle = SOFT;
    c.font = font(68, 700);
    c.textAlign = "center";
    c.fillText(String(row.name).slice(0, 1).toUpperCase(), PAD + THUMB / 2, top + THUMB / 2 + 24);
    c.textAlign = "left";
  }
  let line = top + 32;
  c.fillStyle = INK;
  c.font = font(34, 700);
  for (const text of at.name) {
    c.fillText(text, X, line);
    line += 40;
  }
  for (const spec of at.specs) {
    c.font = font(28);
    c.fillStyle = SOFT;
    c.fillText(spec.label, X, line + 2);
    c.font = font(28, 600);
    c.fillStyle = INK;
    for (const text of spec.lines.length ? spec.lines : [""]) {
      c.fillText(text, X + spec.used, line + 2);
      line += 36;
    }
  }
  const foot = Math.max(top + THUMB - 4, line + 30);
  c.font = font(28);
  c.fillStyle = SOFT;
  c.fillText(row.amount ?? "", X, foot);
  c.font = font(34, 700);
  c.fillStyle = PRICE;
  c.textAlign = "right";
  c.fillText(row.price ?? "", W - PAD, foot);
  c.textAlign = "left";
}

/** PNG files, six products to a picture (or all in one with perPage: Infinity). The total goes on the last. */
export async function drawOrderCards({ shop, rows, total = "", label = "", footer = "", perPage = PER_PAGE }) {
  const [logo, ...images] = await Promise.all([loadImage(logoMark), ...rows.map((r) => loadImage(r.image))]);
  const top = HEAD + (label ? BAND : 0);
  const size = Math.min(perPage, rows.length) || 1;
  const pages = Math.ceil(rows.length / size);
  const files = [];
  for (let page = 0; page < pages; page += 1) {
    const part = rows.slice(page * size, (page + 1) * size);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    let c = canvas.getContext("2d");
    const places = part.map((r) => layout(c, r));
    const last = page === pages - 1;
    const foot = footer ? 88 : 0;
    canvas.height = foot + top + places.reduce((sum, p) => sum + p.height, 0) + (last && total && rows.length > 1 ? 132 : 24);
    c = canvas.getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, W, canvas.height);
    c.fillStyle = BRAND;
    c.fillRect(0, 0, W, 108);
    c.fillStyle = BLUE;
    c.fillRect(0, 100, W, 8);
    const mark = brand(c, logo);
    c.fillStyle = "#fff";
    c.textAlign = "left";
    c.font = font(42, 700);
    const title = pages > 1 ? `${shop} (${page + 1}/${pages})` : shop;
    c.fillText(wrap(title, W - PAD * 2 - mark - 40, 1, (t) => c.measureText(t).width)[0] ?? "", PAD, 68);
    if (label) labelPill(c, label);
    let y = top;
    part.forEach((row, i) => {
      drawRow(c, row, places[i], images[page * size + i], y);
      y += places[i].height;
      if (i < part.length - 1) {
        c.fillStyle = RULE;
        c.fillRect(X, y, W - X - PAD, 2);
      }
    });
    if (last && total && rows.length > 1) {
      c.fillStyle = "#eaf6ff";
      c.fillRect(0, y + 12, W, 120);
      c.fillStyle = INK;
      c.font = font(34, 600);
      c.fillText("Total", PAD, y + 86);
      c.font = font(52, 700);
      c.fillStyle = PRICE;
      c.textAlign = "right";
      c.fillText(total, W - PAD, y + 90);
      c.textAlign = "left";
    }
    if (footer) {
      // Where to find the shop stays on the picture, even where an app drops the words sent with it.
      c.fillStyle = INK;
      c.fillRect(0, canvas.height - foot, W, foot);
      c.fillStyle = BLUE;
      c.font = font(30, 700);
      c.textAlign = "center";
      c.fillText(wrap(`Shop now: ${footer.replace(/^https?:\/\//, "")}`, W - PAD * 2, 1, (t) => c.measureText(t).width)[0] ?? "", W / 2, canvas.height - 34);
      c.textAlign = "left";
    }
    watermark(c, canvas.height);
    const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no picture"))), "image/png"));
    files.push(new File([blob], `order-${page + 1}.png`, { type: "image/png" }));
  }
  return files;
}

/** The words under the picture. */
export function captionFor({ rows, total = "", label = "" }) {
  // Product, specs, cost: three lines for each item, a blank line between items. No greeting, no link.
  const items = rows.map((r) => {
    const specs = [...(r.specs ?? []).map((x) => `${x.label}: ${x.value}`), r.amount && r.amount !== "Qty 1" ? r.amount : null].filter(Boolean).join(" · ");
    return [`*${String(r.name).replace(/[*_~`]/g, "")}*`, specs, r.price].filter(Boolean).join("\n");
  });
  return [label ? `*${label}*` : "", ...items, rows.length > 1 && total ? `*Total: ${total}*` : ""].filter(Boolean).join("\n\n");
}

/** "share" on a phone that can share pictures, "copy" on a computer that can copy one, else null (the plain text link stays). */
export function pictureMode() {
  if (typeof window === "undefined") return null;
  const touch = window.matchMedia?.("(pointer: coarse)")?.matches;
  const probe = typeof File === "function" ? [new File([""], "a.png", { type: "image/png" })] : [];
  if (touch && navigator.canShare?.({ files: probe })) return "share";
  return !touch && navigator.clipboard?.write && typeof window.ClipboardItem === "function" ? "copy" : null;
}
