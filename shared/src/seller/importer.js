import { OTHER_TYPE_ID } from "../productType/other.js";
import { suggestProductType } from "../productType/suggest.js";
import { DB_AVAILABILITY } from "./filters.js";
import { ITEM_DETAIL_LIMITS, SPEC_DEFAULT_GROUP, SPEC_GROUPS, SPEC_LIMITS, cleanHighlights, cleanIncludes, cleanSpecs } from "./itemForm.js";

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 500;
export const IMPORT_FIELDS = ["name", "price_type", "price", "unit", "availability", "section", "tags", "brand", "short_description", "pack_size", "terms", "includes", "highlights"];
export const IMPORT_LABELS = {
  name: "Name", price_type: "Price type", price: "Price", unit: "Unit", availability: "Availability", section: "Section", tags: "Tags",
  brand: "Brand", short_description: "Short description", pack_size: "Pack size", terms: "Terms", includes: "Includes", highlights: "Highlights",
};
export const IMPORT_TEMPLATE = "name\tprice type\tprice\tunit\tavailability\tsection\ttags\tbrand\tshort description\tpack size\tterms\tincludes\thighlights";
// Specification columns are named in the header, one column per row: "spec:Material", or "spec:Measurements/Weight" to choose the group.
export const IMPORT_SPEC_HINT = `Spec columns: spec:Label, or spec:Group/Label (${SPEC_GROUPS.join(", ")}). Separate included items and highlights with |.`;
export const IMPORT_LIST_SEPARATOR = "|";

const HEADERS = {
  name: ["name", "item", "item name", "product", "product name", "title", "service"],
  price_type: ["price type", "price_type", "pricing", "pricing type", "type"],
  price: ["price", "cost", "amount", "kes", "ksh", "price kes", "price (kes)"],
  unit: ["unit", "per", "uom"],
  availability: ["availability", "status", "stock status", "available"],
  section: ["section", "category", "group", "menu section"],
  tags: ["tags", "tag", "keywords"],
  brand: ["brand", "make", "manufacturer"],
  short_description: ["short description", "short_description", "summary", "tagline"],
  pack_size: ["pack size", "pack_size", "pack", "package size"],
  terms: ["terms", "conditions", "terms and conditions"],
  includes: ["includes", "included", "what's included", "whats included", "in the box", "in the pack"],
  highlights: ["highlights", "highlight", "about this item", "key features", "bullet points"],
};

const PRICE_TYPES = {
  fixed: "fixed", price: "fixed",
  from: "from", "starting at": "from", "starts at": "from", "from price": "from",
  range: "range",
  free: "free",
  contact: "contact", "contact for price": "contact", "call for price": "contact", quote: "contact",
};

const AVAILABILITY = {
  available: "available", "in stock": "available", yes: "available",
  limited: "limited_stock", "limited stock": "limited_stock", "low stock": "limited_stock", limited_stock: "limited_stock",
  "out of stock": "out_of_stock", "sold out": "out_of_stock", out_of_stock: "out_of_stock",
  unavailable: "unavailable", no: "unavailable",
  "by appointment": "by_appointment", appointment: "by_appointment", by_appointment: "by_appointment",
};

const FORMULA = /^[\s\u0000-\u001f​﻿]*[=+\-@]/;
export const startsWithFormula = (cell) => typeof cell === "string" && FORMULA.test(cell);

export const safeCell = (cell) => {
  const value = String(cell ?? "");
  return startsWithFormula(value) ? `'${value}` : value;
};

export const checkImportFile = (file) => {
  if (!file) return { ok: false, message: "Choose a file." };
  if (file.size > IMPORT_MAX_BYTES) return { ok: false, message: "That file is over 2 MB. Split it into smaller files." };
  const name = (file.name ?? "").toLowerCase();
  const type = file.type ?? "";
  if (!(name.endsWith(".csv") || name.endsWith(".tsv") || name.endsWith(".txt") || type === "text/csv" || type === "text/tab-separated-values" || type === "text/plain")) {
    return { ok: false, message: "Upload a .csv file." };
  }
  return { ok: true };
};

export const parseDelimited = (input) => {
  let text = String(input ?? "").replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = firstLine.includes("\t") ? "\t" : firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return { delimiter, rows: rows.filter((r) => r.some((c) => c.trim() !== "")) };
};

const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

// "spec:Material" or "spec:Measurements/Weight". The group is only taken from the text before the first "/" when it names one of
// the five groups (any case); otherwise the whole text is the label and the group is the default, so "spec:Width/Height" still works.
export const specColumnOf = (cell, index) => {
  const found = /^\s*spec\s*:\s*(.+?)\s*$/i.exec(String(cell ?? ""));
  if (!found) return null;
  const rest = found[1];
  const slash = rest.indexOf("/");
  if (slash > 0) {
    const group = SPEC_GROUPS.find((g) => g.toLowerCase() === rest.slice(0, slash).trim().toLowerCase());
    const label = rest.slice(slash + 1).trim();
    if (group && label) return { index, group, label };
  }
  return { index, group: SPEC_DEFAULT_GROUP, label: rest };
};

export const detectMapping = (firstRow) => {
  const mapping = Object.fromEntries(IMPORT_FIELDS.map((f) => [f, null]));
  const used = new Set();
  const specs = [];
  firstRow.forEach((cell, index) => {
    const spec = specColumnOf(cell, index);
    if (spec) {
      specs.push(spec);
      used.add(index);
      return;
    }
    const key = norm(cell);
    for (const field of IMPORT_FIELDS) {
      if (mapping[field] === null && !used.has(index) && HEADERS[field].includes(key)) {
        mapping[field] = index;
        used.add(index);
      }
    }
  });
  const matched = Object.values(mapping).filter((v) => v !== null).length + specs.length;
  return { mapping: { ...mapping, specs }, hasHeader: mapping.name !== null && matched >= 2 };
};

const POSITIONAL_FIELDS = IMPORT_FIELDS.slice(0, 7);

export const positionalMapping = (columns) =>
  ({ ...Object.fromEntries(IMPORT_FIELDS.map((f, i) => [f, POSITIONAL_FIELDS.includes(f) && i < columns ? i : null])), specs: [] });

const parsePrice = (raw) => {
  const cleaned = raw.replace(/\s*(kes|ksh|kshs|\/=)\s*/gi, "").replace(/,/g, "").trim();
  if (cleaned === "") return { empty: true };
  const rangeMatch = cleaned.match(/^(\d+(?:\.\d{1,2})?)\s*(?:-|to)\s*(\d+(?:\.\d{1,2})?)$/i);
  if (rangeMatch) return { value: Number(rangeMatch[1]), max: Number(rangeMatch[2]) };
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return { error: "Price must be a number such as 1500." };
  return { value: Number(cleaned) };
};

const TAG_LIMIT = 10;
const LIST_FIELDS = ["includes", "highlights"];
const listOf = (cell) => cell.split(IMPORT_LIST_SEPARATOR).map((part) => part.trim()).filter(Boolean);
export const DETAIL_LIMITS = { brand: 60, short_description: 140, pack_size: ITEM_DETAIL_LIMITS.packSize, terms: ITEM_DETAIL_LIMITS.terms, includes: ITEM_DETAIL_LIMITS.includes.rows, include: ITEM_DETAIL_LIMITS.includes.text, highlights: ITEM_DETAIL_LIMITS.highlights.rows };

export const validateRow = (cells, mapping) => {
  const get = (field) => (mapping[field] === null || mapping[field] === undefined ? "" : String(cells[mapping[field]] ?? "").trim());
  const errors = [];
  const specColumns = Array.isArray(mapping.specs) ? mapping.specs : [];
  for (const field of IMPORT_FIELDS) {
    const index = mapping[field];
    if (index === null || index === undefined) continue;
    const cell = String(cells[index] ?? "");
    // A list cell is checked part by part, because the database checks every line it stores.
    const parts = LIST_FIELDS.includes(field) ? cell.split(IMPORT_LIST_SEPARATOR) : [cell];
    if (parts.some(startsWithFormula)) errors.push(`${IMPORT_LABELS[field]} starts with = + - or @ (spreadsheet formula). Remove that character.`);
  }
  for (const col of specColumns) {
    if (startsWithFormula(String(cells[col.index] ?? ""))) errors.push(`Spec "${col.label}" starts with = + - or @ (spreadsheet formula). Remove that character.`);
  }
  if (errors.length) return { errors };

  const name = get("name");
  if (name.length < 2) errors.push("Name needs at least 2 characters.");
  else if (name.length > 120) errors.push("Name is over 120 characters.");

  const typeRaw = norm(get("price_type"));
  let priceType = null;
  if (typeRaw) {
    priceType = PRICE_TYPES[typeRaw] ?? null;
    if (!priceType) errors.push(`Price type "${get("price_type")}" is not fixed, from, range, free or contact.`);
  }

  const price = parsePrice(get("price"));
  if (price.error) errors.push(price.error);
  if (!priceType && !price.error) priceType = price.empty ? "contact" : price.max !== undefined ? "range" : "fixed";

  let priceValue = null;
  let priceMax = null;
  if (priceType && !price.error) {
    if (priceType === "free") {
      if (!price.empty && price.value !== 0) errors.push("A free item cannot have a price.");
    } else if (priceType === "contact") {
      priceValue = null;
    } else if (price.empty) {
      errors.push("Price is required for this price type.");
    } else if (priceType === "range") {
      if (price.max === undefined) errors.push("A range needs two prices such as 1000-2000.");
      else if (price.max < price.value) errors.push("Range maximum is below the minimum.");
      else {
        priceValue = price.value;
        priceMax = price.max;
      }
    } else if (price.max !== undefined) {
      errors.push("Use the range price type for two prices.");
    } else priceValue = price.value;
    if (priceValue !== null && priceValue > 9999999999.99) errors.push("Price is too large.");
  }

  const unit = get("unit");
  if (unit.length > 30) errors.push("Unit is over 30 characters.");

  const availRaw = norm(get("availability"));
  let availability = "available";
  if (availRaw) {
    availability = AVAILABILITY[availRaw] ?? null;
    if (!availability || !DB_AVAILABILITY.includes(availability)) errors.push(`Availability "${get("availability")}" is not recognised.`);
  }

  const section = get("section");
  if (section.length > 60) errors.push("Section is over 60 characters.");

  const tags = [];
  for (const part of get("tags").split(/[,;|]/)) {
    const tag = part.trim();
    if (tag && !tags.some((t) => t.toLowerCase() === tag.toLowerCase())) tags.push(tag);
  }
  if (tags.length > TAG_LIMIT) errors.push(`Use at most ${TAG_LIMIT} tags.`);
  if (tags.some((t) => t.length > 30)) errors.push("A tag is over 30 characters.");

  const details = {};
  for (const field of ["brand", "short_description", "pack_size", "terms"]) {
    const text = get(field);
    if (text.length > DETAIL_LIMITS[field]) errors.push(`${IMPORT_LABELS[field]} is over ${DETAIL_LIMITS[field]} characters.`);
    else if (text) details[field] = text;
  }
  // Included items and highlights are separated by |, so a comma inside one item stays part of it.
  const includes = [];
  for (const entry of listOf(get("includes"))) if (!includes.some((t) => t.toLowerCase() === entry.toLowerCase())) includes.push(entry);
  if (includes.length > DETAIL_LIMITS.includes) errors.push(`Use at most ${DETAIL_LIMITS.includes} included items.`);
  const includeCheck = cleanIncludes(includes);
  if (Object.keys(includeCheck.errors).length) errors.push(`An included item is over ${DETAIL_LIMITS.include} characters.`);
  else if (includes.length) details.includes = includeCheck.includes;

  const highlightCheck = cleanHighlights(listOf(get("highlights")).map((text) => ({ text })));
  if (highlightCheck.highlights.length + Object.keys(highlightCheck.errors).length > DETAIL_LIMITS.highlights) errors.push(`Use at most ${DETAIL_LIMITS.highlights} highlights.`);
  if (Object.keys(highlightCheck.errors).length) errors.push(`A highlight is over ${ITEM_DETAIL_LIMITS.highlights.text} characters.`);
  else if (highlightCheck.highlights.length) details.highlights = highlightCheck.highlights;

  // One column per specification. An empty cell means the item has no such row.
  const filledSpecs = specColumns
    .map((col) => ({ col, value: String(cells[col.index] ?? "").trim() }))
    .filter((s) => s.value !== "");
  const specCheck = cleanSpecs(filledSpecs.map((s) => ({ group: s.col.group, label: s.col.label, value: s.value })));
  for (const [at, problem] of Object.entries(specCheck.errors)) {
    const label = filledSpecs[Number(at)].col.label;
    for (const message of Object.values(problem)) errors.push(`Spec "${label}": ${message}`);
  }
  if (specCheck.specs.length > SPEC_LIMITS.rows) errors.push(`Use at most ${SPEC_LIMITS.rows} specifications.`);
  else if (specCheck.specs.length) details.specs = specCheck.specs;

  if (errors.length) return { errors };
  return {
    errors: [],
    value: { name, price_type: priceType, price: priceValue, price_max: priceMax, unit: unit || null, availability, section: section || null, tags, ...details },
  };
};

export const validateImport = (rows, mapping, { hasHeader = true, premium = false, remaining = 0 } = {}) => {
  if (!premium) return { locked: true, message: "Paste and CSV import is part of the Premium plan.", valid: [], rejected: [], total: 0 };
  const body = hasHeader ? rows.slice(1) : rows;
  if (body.length === 0) return { locked: false, tooMany: false, message: "No rows found.", valid: [], rejected: [], total: 0 };
  if (body.length > IMPORT_MAX_ROWS) {
    return { locked: false, tooMany: true, message: `That is ${body.length} rows. Import at most ${IMPORT_MAX_ROWS} rows at a time.`, valid: [], rejected: [], total: body.length };
  }
  if (mapping.name === null || mapping.name === undefined) {
    return { locked: false, tooMany: false, message: "Choose which column holds the item name.", valid: [], rejected: [], total: body.length };
  }
  const valid = [];
  const rejected = [];
  body.forEach((cells, i) => {
    const rowNumber = i + 1 + (hasHeader ? 1 : 0);
    const result = validateRow(cells, mapping);
    if (result.errors.length) rejected.push({ row: rowNumber, cells, errors: result.errors });
    else valid.push({ row: rowNumber, cells, value: result.value });
  });
  const room = Math.max(0, remaining);
  const accepted = valid.slice(0, room);
  for (const over of valid.slice(room)) {
    rejected.push({ row: over.row, cells: over.cells, errors: [`Over your plan limit. You can add ${room} more ${room === 1 ? "item" : "items"}.`] });
  }
  rejected.sort((a, b) => a.row - b.row);
  return { locked: false, tooMany: false, message: null, valid: accepted, rejected, total: body.length, overLimit: valid.length - accepted.length };
};

const csvCell = (value) => {
  const text = safeCell(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const errorReportCsv = (rejected, headers = []) => {
  const width = Math.max(0, ...rejected.map((r) => r.cells.length), headers.length);
  const head = ["Row", "Problems", ...Array.from({ length: width }, (_, i) => headers[i] ?? `Column ${i + 1}`)];
  const lines = rejected.map((r) => [String(r.row), r.errors.join(" "), ...r.cells].map(csvCell).join(","));
  return [head.map(csvCell).join(","), ...lines].join("\r\n");
};

// Each row carries its spreadsheet row number, which the database hands back if it has to skip the row.
export const toImportPayload = (valid) => valid.map((v) => ({ ...v.value, row: v.row }));

/**
 * Settles the product type of every valid row. A row keeps the type it names (a known "product_type_id"); otherwise the template type the
 * seller picked in the dialog; otherwise a name that clearly maps to ONE type (high confidence) is given it. Anything else goes to
 * `needsType`, with its candidates, for the seller to settle (suggest: false never applies a guess: a clear one is listed as "not_applied"). "Other" is never guessed (a seller may name it). Nothing here makes a row
 * live: imported rows are drafts (seller_import_items), and the publish gate (0189) refuses an untyped one later, so needsType is a
 * to-do list, not a refusal.
 * @returns {{ typed: {row:number,value:object,source:"column"|"template"|"suggested",live:false}[], needsType: {row:number,name:string,reason:"no_match"|"several_match"|"not_applied"|"unknown_type",candidates:string[],live:false}[] }}
 */
export const resolveImportTypes = (valid, types, { templateTypeId = null, categoryId = "", suggest = true } = {}) => {
  const known = new Set((types ?? []).map((t) => t.id));
  const guessable = (types ?? []).filter((t) => t.id !== OTHER_TYPE_ID);
  const typed = [];
  const needsType = [];
  for (const v of valid) {
    const named = typeof v.value.product_type_id === "string" ? v.value.product_type_id.trim() : "";
    const name = v.value.name ?? "";
    if (named) {
      if (known.has(named)) typed.push({ row: v.row, value: { ...v.value, product_type_id: named }, source: "column", live: false });
      else needsType.push({ row: v.row, name, reason: "unknown_type", candidates: [], live: false });
      continue;
    }
    if (templateTypeId && known.has(templateTypeId)) {
      typed.push({ row: v.row, value: { ...v.value, product_type_id: templateTypeId }, source: "template", live: false });
      continue;
    }
    const s = suggestProductType(name, guessable, { categoryId, brand: v.value.brand ?? "" });
    // suggest: false keeps a guess from being applied; it is still offered as the candidate, and the seller decides.
    if (suggest && s.confidence === "high" && s.typeId) {
      typed.push({ row: v.row, value: { ...v.value, product_type_id: s.typeId }, source: "suggested", live: false });
      continue;
    }
    const candidates = s.candidates.filter((c) => c.score > 0).map((c) => c.typeId);
    const reason = s.confidence === "none" ? "no_match" : s.confidence === "high" ? "not_applied" : "several_match";
    needsType.push({ row: v.row, name, reason, candidates, live: false });
  }
  return { typed, needsType };
};
