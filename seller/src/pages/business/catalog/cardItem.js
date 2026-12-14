import { formatKes } from "@epicmkt/shared";
import { mediaUrl } from "../../../api/shape.js";

const PRICED = ["fixed", "from", "range"];

export const cardItemOf = (item) => {
  const priced = PRICED.includes(item.priceType) && typeof item.price === "number";
  const sale = priced && typeof item.salePrice === "number" && item.salePrice < item.price ? item.salePrice : item.price;
  const pricing = priced
    ? { regularPrice: item.price, salePrice: sale, savings: item.price - sale, discountPercent: item.price > 0 ? Math.round(((item.price - sale) / item.price) * 100) : 0, variants: [] }
    : null;
  const stockLeft = item.trackStock && item.showStockCount && item.stockCount > 0 ? item.stockCount : null;
  return { id: item.id, name: item.name, imageUrl: mediaUrl(item.imagePaths?.[0]), pricing, availability: item.availability, stockLeft };
};

// `fmt` shows a shilling amount in the dashboard currency (useMoney().fmt); by default shillings.
export const priceText = (item, fmt = formatKes) => {
  if (item.priceType === "free") return "Free";
  if (item.priceType === "contact" || typeof item.price !== "number") return "Contact for price";
  if (item.priceType === "from") return `From ${fmt(item.price)}`;
  if (item.priceType === "range") return `${fmt(item.price)} to ${fmt(item.priceMax ?? item.price)}`;
  return fmt(item.price);
};

export const readDevicePref = (key, fallback, allowed) => {
  let stored = null;
  try { stored = localStorage.getItem(key); } catch { stored = null; }
  return allowed.includes(stored) ? stored : fallback;
};

export const storeDevicePref = (key, value) => {
  try { localStorage.setItem(key, value); } catch { return; }
};
