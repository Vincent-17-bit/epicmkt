// One link preview for a whole order: every item's chosen photo in a grid, put together by Cloudinary from the URL alone (no function of
// our own and nothing to install). The link reads /b/<shop>?o=<itemId>~<option>,<itemId>~<option>, in the order the message lists them.
import { isCloudinaryId } from "../../../shared/src/seller/images.js";

const CELL = 400;
export const MAX_PHOTOS = 15;
// Columns for each count, chosen so rows stay even; a shorter last row is centred.
const COLUMNS = { 2: 2, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4, 8: 4, 9: 3, 10: 5, 11: 4, 12: 4, 13: 5, 14: 5, 15: 5 };

// The link carries each item's id in its short form (22 characters for 36), so a long order still fits one message.
const longId = (text) => {
  if (!/^[A-Za-z0-9_-]{22}$/.test(text)) return text;
  const hex = [...atob(`${text.replace(/-/g, "+").replace(/_/g, "/")}==`)].map((c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export function gridPositions(count) {
  const cols = COLUMNS[count];
  const rows = Math.ceil(count / cols);
  const cells = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? count - row * cols : cols;
    return { x: ((cols - inRow) * CELL) / 2 + (i % cols) * CELL, y: row * CELL };
  });
  return { width: cols * CELL, height: rows * CELL, cells };
}

export function parseOrder(text) {
  return String(text ?? "")
    .split(",")
    .slice(0, MAX_PHOTOS)
    .map((part) => {
      const [id, variant = ""] = part.split("~");
      return { id: longId(id.trim()), variant: variant.slice(0, 200) };
    })
    .filter((x) => x.id);
}

/** Cloudinary public ids, in order, to one square-celled JPEG. Null with fewer than two it can place. */
export function collageUrl(cloudName, paths) {
  const ids = paths.filter((p) => p && isCloudinaryId(p)).slice(0, MAX_PHOTOS);
  if (!cloudName || ids.length < 2) return null;
  const { width, height, cells } = gridPositions(ids.length);
  const cell = `c_pad,b_white,w_${CELL},h_${CELL}`;
  const layers = ids.slice(1).map((id, i) => `l_${id.replace(/\//g, ":")}/${cell}/fl_layer_apply,g_north_west,x_${cells[i + 1].x},y_${cells[i + 1].y}`);
  const steps = [cell, `c_pad,g_north_west,b_white,w_${width},h_${height}`, ...layers, "f_jpg,q_auto:good,c_limit,w_1000"];
  return `https://res.cloudinary.com/${cloudName}/image/upload/${steps.join("/")}/${ids[0]}`;
}
