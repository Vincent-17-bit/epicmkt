import { MEASURE_UNITS, PRICE_RULES, checkMeasureSettings, measureMeaning } from "@epicmkt/shared";
import { formatDate } from "./time.js";

export { MEASURE_UNITS, PRICE_RULES, measureMeaning };
export const DISPLAYS = [
  ["button", "Buttons"],
  ["swatch", "Colour swatches"],
  ["text-card", "Text cards"],
  ["image-card", "Photo cards"],
  ["dropdown", "Dropdown list"],
];
export const MAX_AXES = 3;
export const KINDS = [
  ["good", "Goods"],
  ["service", "Service"],
  ["package", "Package (several things sold together)"],
];
export const QUANTITY_MODES = [
  ["units", "Whole units (1, 2, 3)"],
  ["measure", "A measure (1.5 kg, 3 m)"],
  ["none", "No quantity (buyers contact or book)"],
];
export const AFFECTS_PRICE = [
  ["auto", "Decide from the prices"],
  ["yes", "Yes, each value can have its own price"],
  ["no", "No, it never changes the price"],
];
export const PRICE_RULE_LABELS = {
  "per-duration": "Per time (hours, days, nights)",
  "per-distance": "Per distance or load",
  "per-visit": "Per visit or session",
  "per-job": "Per job",
  "quantity-packs": "By pack or bulk size",
  "tiers-by-pages": "By number of pages",
  "per-model": "Per model",
  "per-guest": "Per guest",
};
const PRICE_FLAG = { auto: "auto", yes: true, no: false };
const priceChoice = (v) => (v === true ? "yes" : v === false ? "no" : "auto");

const slug = (s, sep) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, sep).replace(new RegExp(`^${sep}|${sep}$`, "g"), "");
export const axisKey = (label) => slug(label, "_").replace(/^[0-9_]+/, "").slice(0, 30);
export const typeId = (name) => slug(name, "-").replace(/^[0-9-]+/, "").slice(0, 40);

let seq = 0;
const uid = () => `a${++seq}`;

const EDITED = new Set(["key", "label", "display", "scale", "open", "optional", "affectsPrice", "suggested"]);

// What the editor starts from: the saved draft when there is one (the admin carries on where they stopped), else the live type.
export const sourceOf = (type) => (type?.draft ? { ...type, ...type.draft } : type);

export const toDraft = (given) => {
  const type = sourceOf(given);
  return {
    id: type?.id ?? "",
    isNew: !type,
    name: type?.name ?? "",
    kind: type?.kind ?? "good",
    quantityMode: type?.quantityMode ?? "units",
    measureUnit: type?.extras?.measureUnit ?? "",
    measureMin: type?.extras?.measureMin ?? "",
    measureStep: type?.extras?.measureStep ?? "",
    priceRule: type?.extras?.priceRule ?? "",
    worksWith: type?.extras?.worksWith?.enabled === true,
    worksWithPartners: (type?.extras?.worksWith?.partners ?? []).join(", "),
    sizeChartId: type?.sizeChartId ?? "",
    departmentId: type?.departmentId ?? "",
    categoryIds: [...(type?.categoryIds ?? [])],
    restrictedTo: [...(type?.restrictedTo ?? [])],
    active: type?.active ?? true,
    axes: (type?.axes ?? []).map((a) => ({
      uid: uid(),
      key: a.key,
      label: a.label,
      display: a.display,
      scale: a.scale ?? "",
      // open is true or the kind of value sellers type ("colour", "material"): the box shows either as ticked, and a kind is kept.
      open: Boolean(a.open),
      openKind: typeof a.open === "string" ? a.open : null,
      optional: a.optional === true,
      affectsPrice: priceChoice(a.affectsPrice),
      suggestedText: (a.suggested ?? []).map((s) => s.label).join(", "),
      // Everything the form does not edit (dependsOn, the seeds' sizeChart ...) is carried through unchanged.
      extra: Object.fromEntries(Object.entries(a).filter(([k]) => !EDITED.has(k))),
    })),
  };
};

export const blankAxis = () => ({ uid: uid(), key: "", label: "", display: "button", scale: "", open: false, openKind: null, optional: false, affectsPrice: "auto", suggestedText: "", extra: {} });

const labels = (text) => [...new Set(String(text).split(",").map((s) => s.trim()).filter(Boolean))];

// The type as it is saved. AxisDef fields left at their defaults (no scale, not open, not optional, price "auto") are left out,
// so a type that never used them saves exactly as before.
const numberOrNull = (v) => (v === "" || v == null ? null : Number(v));

export const parsePartners = (text) => {
  const seen = new Set();
  return String(text ?? "").split(/[,\n]/).map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
};

const extrasOf = (d) => {
  const measured = (d.quantityMode ?? "units") === "measure";
  return {
    ...(measured && d.measureUnit ? { measureUnit: d.measureUnit } : {}),
    ...(measured && numberOrNull(d.measureMin) !== null ? { measureMin: numberOrNull(d.measureMin) } : {}),
    ...(measured && numberOrNull(d.measureStep) !== null ? { measureStep: numberOrNull(d.measureStep) } : {}),
    ...(d.priceRule ? { priceRule: d.priceRule } : {}),
    ...(d.worksWith ? { worksWith: { enabled: true, partners: parsePartners(d.worksWithPartners) } } : {}),
  };
};

export const toType = (d) => ({
  name: d.name.trim(),
  kind: d.kind ?? "good",
  quantityMode: d.quantityMode ?? "units",
  extras: extrasOf(d),
  sizeChartId: d.sizeChartId || null,
  departmentId: d.departmentId || null,
  categoryIds: d.categoryIds,
  restrictedTo: d.restrictedTo ?? [],
  active: d.active,
  axes: d.axes.map((a) => {
    const suggested = labels(a.suggestedText).map((label) => ({ id: slug(label, "-"), label }));
    return {
      key: a.key || axisKey(a.label),
      label: a.label.trim(),
      display: a.display,
      ...(a.scale ? { scale: a.scale } : {}),
      ...(a.open ? { open: a.openKind ?? true } : {}),
      ...(a.optional ? { optional: true } : {}),
      ...(a.affectsPrice && a.affectsPrice !== "auto" ? { affectsPrice: PRICE_FLAG[a.affectsPrice] } : {}),
      ...(suggested.length ? { suggested } : {}),
      ...a.extra,
    };
  }),
});

export function validate(d) {
  const errors = [];
  if (!d.name.trim()) errors.push("Give the type a name.");
  if (d.isNew && !typeId(d.name)) errors.push("The name needs letters so an id can be made from it.");
  const keys = new Set();
  d.axes.forEach((a, i) => {
    if (!a.label.trim()) errors.push(`Option ${i + 1} needs a name.`);
    const key = a.key || axisKey(a.label);
    if (a.label.trim() && !key) errors.push(`Option ${i + 1} needs a name that starts with a letter.`);
    if (key && keys.has(key)) errors.push(`Two options are both called “${a.label.trim()}”.`);
    keys.add(key);
    if (labels(a.suggestedText).length > 40) errors.push(`Option ${i + 1} has too many suggested values (40 at most).`);
  });
  if (d.axes.length > MAX_AXES) errors.push(`A type can have at most ${MAX_AXES} options.`);
  if (d.kind && !KINDS.some(([id]) => id === d.kind)) errors.push("Pick what kind of thing this type is.");
  if (d.quantityMode && !QUANTITY_MODES.some(([id]) => id === d.quantityMode)) errors.push("Pick how buyers choose a quantity.");
  if (d.worksWith) {
    const partners = parsePartners(d.worksWithPartners);
    if (partners.length > 12) errors.push("Works with can suggest at most 12 devices or products.");
    if (partners.some((x) => x.length > 40)) errors.push("Each Works with suggestion must be 40 characters or fewer.");
  }
  errors.push(...checkMeasureSettings({ quantityMode: d.quantityMode ?? "units", unit: d.measureUnit, min: numberOrNull(d.measureMin) ?? NaN, step: numberOrNull(d.measureStep) ?? NaN, priceRule: d.priceRule }));
  return { ok: errors.length === 0, errors, type: toType(d) };
}

export const isDirty = (d, original) => JSON.stringify(toType(d)) !== JSON.stringify(original ? toType(toDraft(original)) : null);

// Does the editor hold something other than the live type? (A saved draft that differs counts, so Publish stays on.)
export const differsFromLive = (d, type) => {
  if (!type) return true;
  const { draft, ...liveOnly } = type;
  return JSON.stringify(toType(d)) !== JSON.stringify(toType(toDraft(liveOnly)));
};

// "Version 3, published 12 Nov 2026" / "Not published yet" / a live type from before versions were kept.
export const versionText = (type) => {
  if (!type || type.unpublished) return "Not published yet";
  if (!type.version) return "Live since before versions were kept";
  const when = type.publishedAt ? formatDate(type.publishedAt) : null;
  return `Version ${type.version}${when ? `, published ${when}` : ""}`;
};

export const SAVE_ERRORS = {
  forbidden: "Only the owner can change product types.",
  invalid_type_id: "That id is not allowed. Use letters, digits and dashes.",
  invalid_type_name: "The name must be 1 to 60 characters.",
  invalid_department: "That department no longer exists.",
  invalid_categories: "One of the chosen categories no longer exists.",
  invalid_axes: "The server rejected these options. Check names and suggested values.",
  invalid_kind: "Pick goods, service or package.",
  invalid_quantity_mode: "Pick how buyers choose a quantity.",
  invalid_extras: "The quantity settings are not valid.",
  invalid_measure_unit: "Pick the unit buyers count in.",
  invalid_measure_step: "The smallest amount and step must be more than 0, and the amount a whole number of steps.",
  invalid_price_rule: "Pick a price rule from the list.",
  invalid_size_chart: "That size chart no longer exists. Pick another or none.",
  invalid_restricted_to: "One of the shop categories it is restricted to no longer exists.",
  no_draft: "There is no draft to publish. Save a draft first.",
  invalid_note: "Keep the version note under 200 characters.",
};
export const saveError = (e) => SAVE_ERRORS[e?.code ?? e?.message] ?? SAVE_ERRORS[String(e?.message ?? "").match(/[a-z_]+/)?.[0]] ?? "Could not save. Try again.";
