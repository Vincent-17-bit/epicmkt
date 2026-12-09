import { EMPTY_FILTERS } from "./serviceFilters.js";

export const EMPTY_STORE = { query: "", page: 1, filters: EMPTY_FILTERS };

const SORT_IN = { relevance: "relevance", "date-desc": "newest", popular: "popular", "price-asc": "price_asc", "price-desc": "price_desc" };
const SORT_OUT = Object.fromEntries(Object.entries(SORT_IN).map(([word, value]) => [value, word]));
const OWNED = ["k", "s", "i", "cat", "brand", "low-price", "high-price", "offer", "new", "page"];
const amount = (v) => (/^\d{1,9}$/.test(String(v ?? "")) ? String(v) : "");
const page = (v) => (/^\d{1,4}$/.test(String(v ?? "")) && Number(v) >= 1 ? Number(v) : 1);

export function parseStore(params) {
  return {
    query: (params.get("k") ?? "").trim().slice(0, 80),
    page: page(params.get("page")),
    filters: {
      dept: params.get("i") ?? "",
      section: params.get("cat") ?? "",
      brands: params.getAll("brand").filter(Boolean).slice(0, 40),
      offer: params.get("offer") === "1",
      fresh: params.get("new") === "1",
      min: amount(params.get("low-price")),
      max: amount(params.get("high-price")),
      sort: SORT_IN[params.get("s")] ?? ""
    }
  };
}

export function writeStore(base, state) {
  const out = new URLSearchParams(base);
  for (const key of OWNED) out.delete(key);
  const f = state.filters;
  if (state.query.trim()) out.set("k", state.query.trim().slice(0, 80));
  if (f.sort && SORT_OUT[f.sort]) out.set("s", SORT_OUT[f.sort]);
  if (f.dept) out.set("i", f.dept);
  if (f.section) out.set("cat", f.section);
  for (const brand of f.brands) out.append("brand", brand);
  if (f.min !== "") out.set("low-price", f.min);
  if (f.max !== "") out.set("high-price", f.max);
  if (f.offer) out.set("offer", "1");
  if (f.fresh) out.set("new", "1");
  if (state.page > 1) out.set("page", String(state.page));
  return out;
}

const priceLabel = (min, max) => {
  if (min !== "" && max !== "") {
    const [lo, hi] = Number(min) <= Number(max) ? [min, max] : [max, min];
    return `KSh ${Number(lo)} to ${Number(hi)}`;
  }
  return min !== "" ? `KSh ${Number(min)} and over` : `Up to KSh ${Number(max)}`;
};

export function activeChips(f, departments = []) {
  const chips = [];
  if (f.dept) {
    const found = departments.find((d) => (d.id ?? "other") === f.dept);
    chips.push({ kind: "dept", value: f.dept, label: found?.name ?? f.dept });
  }
  if (f.section) chips.push({ kind: "section", value: f.section, label: f.section });
  for (const brand of f.brands) chips.push({ kind: "brand", value: brand, label: brand });
  if (f.min !== "" || f.max !== "") chips.push({ kind: "price", value: "price", label: priceLabel(f.min, f.max) });
  if (f.offer) chips.push({ kind: "offer", value: "offer", label: "On offer" });
  if (f.fresh) chips.push({ kind: "fresh", value: "fresh", label: "New arrivals" });
  return chips;
}

export function removeChip(f, chip) {
  if (chip.kind === "dept") return { ...f, dept: "" };
  if (chip.kind === "section") return { ...f, section: "" };
  if (chip.kind === "brand") return { ...f, brands: f.brands.filter((b) => b !== chip.value) };
  if (chip.kind === "price") return { ...f, min: "", max: "" };
  if (chip.kind === "offer") return { ...f, offer: false };
  if (chip.kind === "fresh") return { ...f, fresh: false };
  return f;
}
