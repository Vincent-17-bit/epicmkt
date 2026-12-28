// One link preview for a whole order: every item's chosen photo in a grid, put together by Cloudinary from the URL alone (no function of
// our own and nothing to install). The link reads /b/<shop>?o=<itemId>~<option>,<itemId>~<option>, in the order the message lists them.
import { isCloudinaryId } from "../../../shared/src/seller/images.js";

const CELL = 400;
export const MAX_PHOTOS = 9;

export function parseOrder(text) {
  return String(text ?? "")
    .split(",")
    .slice(0, MAX_PHOTOS)
    .map((part) => {
      const [id, variant = ""] = part.split("~");
      return { id: id.trim(), variant: variant.slice(0, 200) };
    })
    .filter((x) => x.id);
}

/** Cloudinary public ids, in order, to one square-celled JPEG. Null with fewer than two it can place. */
export function collageUrl(cloudName, paths) {
  const ids = paths.filter((p) => p && isCloudinaryId(p)).slice(0, MAX_PHOTOS);
  if (!cloudName || ids.length < 2) return null;
  const cols = ids.length <= 4 ? 2 : 3;
  const width = cols * CELL;
  const height = Math.ceil(ids.length / cols) * CELL;
  const cell = `c_pad,b_white,w_${CELL},h_${CELL}`;
  const layers = ids.slice(1).map((id, i) => `l_${id.replace(/\//g, ":")}/${cell}/fl_layer_apply,g_north_west,x_${((i + 1) % cols) * CELL},y_${Math.floor((i + 1) / cols) * CELL}`);
  const steps = [cell, `c_pad,g_north_west,b_white,w_${width},h_${height}`, ...layers, "f_jpg,q_auto:good,c_limit,w_1000"];
  return `https://res.cloudinary.com/${cloudName}/image/upload/${steps.join("/")}/${ids[0]}`;
}
