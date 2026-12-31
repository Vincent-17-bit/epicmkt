export const WORKS_WITH_LIMITS = Object.freeze({ label: 40, note: 140, partner: 60, result: 120, fits: 30, fit: 40 });

const text = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

export const worksWithForm = (stored) => {
  const w = stored && typeof stored === "object" ? stored : {};
  return {
    label: w.label ?? "",
    note: w.note ?? "",
    partner: w.partner?.name ?? "",
    // The other product's picture: an extra picture's id in storage (migration 0228), its path or URL where buyers see it.
    ...(typeof w.partner?.image === "string" && w.partner.image ? { image: w.partner.image } : {}),
    required: w.partner ? w.partner.required !== false : true,
    result: w.result ?? "",
    fits: Array.isArray(w.fits) ? [...w.fits] : []
  };
};

export const emptyWorksWith = () => worksWithForm(null);

const uniq = (list) => {
  const seen = new Set();
  return list.filter((v) => {
    const k = v.toLowerCase();
    if (!v || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

export function checkWorksWith(form) {
  const L = WORKS_WITH_LIMITS;
  const f = form && typeof form === "object" ? form : {};
  const label = text(f.label);
  const note = text(f.note);
  const partner = text(f.partner);
  const result = text(f.result);
  const image = typeof f.image === "string" ? f.image.trim() : "";
  const fits = uniq((Array.isArray(f.fits) ? f.fits : []).map(text));
  const errors = {};
  if (label.length > L.label) errors.label = "too_long";
  if (note.length > L.note) errors.note = "too_long";
  if (partner.length > L.partner) errors.partner = "too_long";
  if (result.length > L.result) errors.result = "too_long";
  if (fits.length > L.fits) errors.fits = "too_many";
  else if (fits.some((x) => x.length > L.fit)) errors.fits = "too_long";
  // A heading name or a "together" line needs the other product. A one-line note may also explain a compatible list on its own.
  if (!partner && (label || result || (note && !fits.length))) errors.partner = errors.partner ?? "required";
  if (!partner && !fits.length) return Object.keys(errors).length ? { ok: false, value: null, errors } : { ok: true, value: null, errors };
  const value = {
    ...(label ? { label } : {}),
    ...(note ? { note } : {}),
    ...(partner ? { partner: { name: partner, required: f.required !== false, ...(image ? { image } : {}) } } : {}),
    ...(result ? { result } : {}),
    ...(fits.length ? { fits } : {})
  };
  return { ok: Object.keys(errors).length === 0, value, errors };
}

export function cleanWorksWith(stored) {
  const r = checkWorksWith(worksWithForm(stored));
  if (r.value) return r.value;
  return null;
}

export const worksWithTitle = (w) => {
  const label = w?.label || w?.partner?.name || "";
  return label ? `Works with ${label}` : "Compatibility";
};
