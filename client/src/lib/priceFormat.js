import { fromKes, toKes } from "../../../shared/src/money/currency.js";
import { formatKes } from "../../../shared/src/utils.js";
// Pure helpers (no React, no store) so the server-side bundles can use them too.

// Price filters work in shillings (the URL, the filter logic and the data all hold KES). What the shopper sees and types is in
// the currency they picked in the header: these turn a typed amount into shillings and a shillings amount into what to show.

const empty = (v) => v === "" || v === null || v === undefined;

/** A shillings amount as the text to put in a box in `code` ("" stays empty). Dollars keep cents. */
export const shownAmount = (kes, code) => {
  if (empty(kes) || !Number.isFinite(Number(kes))) return "";
  return code === "USD" ? String(Number(fromKes(kes, "USD").toFixed(2))) : String(kes);
};

/** What was typed in `code` as shillings, to the cent ("" stays empty). */
export const enteredKes = (text, code) => {
  if (empty(text) || !Number.isFinite(Number(text))) return "";
  return code === "USD" ? String(Math.round(toKes(text, "USD") * 100) / 100) : String(text);
};

/** Keep only what a price can hold: digits, plus one decimal point in dollars. */
export const cleanAmount = (text, code) => {
  const s = String(text ?? "");
  if (code !== "USD") return s.replace(/\D/g, "").slice(0, 9);
  const [whole, ...rest] = s.replace(/[^\d.]/g, "").split(".");
  return (rest.length ? `${whole.slice(0, 9)}.${rest.join("").slice(0, 2)}` : whole.slice(0, 9));
};

/** "Under X", "X to Y", "X and up" for a shillings window, in the display currency. */
export const rangeLabel = (min, max) => {
  const lo = empty(min) || Number(min) <= 0 ? null : Number(min);
  const hi = empty(max) ? null : Number(max);
  if (lo === null && hi === null) return "Any price";
  if (lo === null) return `Under ${formatKes(hi)}`;
  if (hi === null) return `${formatKes(lo)} and up`;
  return `${formatKes(lo)} to ${formatKes(hi)}`;
};
