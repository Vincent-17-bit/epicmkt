import { flashRowInKes } from "../shopCurrency.js";
import { variantPricing, variantsOf, BUSINESS_TIME_ZONE, distanceKm, imageUrl, isCloudinaryId, PLAN_FEATURES, slugify, statusOf, todayHours, cleanNotices, cleanWorksWith, imageSrcSet } from "@epicmkt/shared";
import { shopperZone } from "../../lib/shopperZone.js";

const SHORT_MAX = 140;

// Where stored pictures come from. New pictures live in Cloudinary: a stored value with no file extension is a Cloudinary public id
// and becomes https://res.cloudinary.com/<VITE_CLOUDINARY_CLOUD_NAME>/image/upload/<transform>/<id> (see shared/src/seller/images.js).
// Pictures stored before the move still come from the Supabase bucket until scripts/migrate-images-to-cloudinary.mjs moves them;
// for those, VITE_MEDIA_HOSTS may list extra mirrors or CDN origins (comma separated; each must serve the bucket's files at
// <host>/<path>). Each file is then pinned to one host by a hash of its path, so a given picture always keeps the same url,
// which keeps browser and CDN caches warm.
const CLOUD_NAME = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME ?? "").trim();
const MEDIA_HOSTS = String(import.meta.env.VITE_MEDIA_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim().replace(/\/$/, ""))
  .filter(Boolean);

const pathHash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

export const mediaUrl = (path) => {
  if (!path) return null;
  if (isCloudinaryId(path)) return imageUrl(path, { cloudName: CLOUD_NAME });
  if (MEDIA_HOSTS.length) return `${MEDIA_HOSTS[pathHash(path) % MEDIA_HOSTS.length]}/${path}`;
  return `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/seller-media/${path}`;
};

const MAX_LIST = 50;   // what's included can have 50 lines (migration 0137)
const MAX_SPECS = 200;  // the database allows 200 rows (migration 0137)

const textOf = (value) => (typeof value === "string" ? value.trim() : "");

const listOf = (value) => (Array.isArray(value) ? value.map(textOf).filter(Boolean).slice(0, MAX_LIST) : []);

const highlightsOf = (value) => {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    if (typeof entry === "string") {
      const text = textOf(entry);
      if (text) out.push(text);
    } else if (entry && typeof entry === "object") {
      const text = textOf(entry.text);
      const title = textOf(entry.title);
      if (text) out.push({ ...(title ? { title } : {}), text });
    }
    if (out.length >= MAX_LIST) break;
  }
  return out;
};

const specsOf = (value) => {
  if (!Array.isArray(value)) return [];
  const rows = [];
  for (const spec of value) {
    if (!spec || typeof spec !== "object") continue;
    const label = textOf(spec.label);
    const val = typeof spec.value === "number" && Number.isFinite(spec.value) ? String(spec.value) : textOf(spec.value);
    const group = textOf(spec.group);
    if (label && val) rows.push({ label, value: val, ...(group ? { group } : {}) });
    if (rows.length >= MAX_SPECS) break;
  }
  return rows;
};

const countOf = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);

const num = (value) => (value === null || value === undefined ? null : Number(value));

const shorten = (text) => {
  if (text.length <= SHORT_MAX) return text;
  const cut = text.slice(0, SHORT_MAX);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\s]+$/, "")}…`;
};

// Exceptions (closed days, special hours) override the weekly hours for their date. A missing list means none.
const statusFor = (hours, exceptions, timeZone, viewerZone) => {
  try {
    return statusOf(hours, exceptions, undefined, timeZone, viewerZone);
  } catch {
    return statusOf({}, []);
  }
};

export const statusCard = (hours, exceptions, timeZone) => {
  const { isOpen, line } = statusFor(hours, exceptions, timeZone);
  return { isOpen, statusLine: line, hours, exceptions: exceptionsOf(exceptions), timezone: timeZone };
};

const exceptionsOf = (value) => (Array.isArray(value) ? value : []);

const originOf = (origin) => (origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng) ? origin : null);

const distanceFrom = (origin, lat, lng) => {
  const from = originOf(origin);
  return from && Number.isFinite(lat) && Number.isFinite(lng) ? distanceKm(from, { lat, lng }) : null;
};

// `range` is { min, max } when the item's combinations are priced differently (migration 0096). priceMin is the lowest price a buyer pays now.
export const pricingOf = (regularPrice, salePrice, priceType, unit, variants = [], priceFor, range = null) => {
  const ranged = range && Number.isFinite(range.min) && Number.isFinite(range.max) && range.min < range.max;
  return {
    regularPrice,
    salePrice,
    savings: regularPrice - salePrice,
    discountPercent: regularPrice > 0 ? Math.round(((regularPrice - salePrice) / regularPrice) * 100) : 0,
    unit: unit ?? null,
    priceType: priceType ?? "fixed",
    variants: variantPricing(variants, priceFor),
    ...(ranged ? { hasRange: true, priceMin: salePrice < regularPrice ? Math.min(salePrice, range.min) : range.min, priceMax: range.max } : {})
  };
};
/** The price range of a public_items row, or null when every combination costs the same. */
export const rangeOfRow = (row) => {
  const min = row?.price_min === null || row?.price_min === undefined ? NaN : Number(row.price_min);
  const max = row?.price_high === null || row?.price_high === undefined ? NaN : Number(row.price_high);
  return Number.isFinite(min) && Number.isFinite(max) && min < max ? { min, max } : null;
};

// A page-section picture (migration 0138): the url at a width that fits most frames, a srcset for every screen, and the stored size.
// `toUrl` turns the stored path into a url (the preview passes its own, for files that are not uploaded yet).
export const sectionPicture = (p, toUrl = mediaUrl) => {
  if (!p || typeof p !== "object") return null;
  const url = toUrl(p);
  if (!url) return null;
  const w = Number(p.width);
  const h = Number(p.height);
  return { url, srcSet: imageSrcSet(url, [480, 800, 1200, 1600, 2000]), width: Number.isFinite(w) && w > 0 ? w : null, height: Number.isFinite(h) && h > 0 ? h : null };
};
const sectionGalleryOf = (list, toUrl) => (Array.isArray(list) ? list : [])
  .map((g) => { const pic = sectionPicture(g, toUrl); return pic ? { ...pic, label: textOf(g.label) || null, caption: textOf(g.caption) || null } : null; })
  .filter(Boolean)
  .slice(0, 5);
const brandPageOf = (b, toUrl) => {
  if (!b || typeof b !== "object") return null;
  const banner = sectionPicture(b.banner, toUrl);
  const cards = (Array.isArray(b.cards) ? b.cards : []).map((c) => { const pic = sectionPicture(c, toUrl); return pic ? { ...pic, caption: textOf(c.caption) || null } : null; }).filter(Boolean).slice(0, 8);
  return banner || cards.length ? { banner, cards } : null;
};
const pathUrl = (p) => mediaUrl(p?.path);
// The other product's picture in Works with arrives as a stored path (or, in the seller's preview, a picture like any section's).
const partnerPictureOf = (w, toUrl) => {
  const given = w?.partner?.image;
  if (!given) return w;
  const { image: _stored, ...partner } = w.partner;
  const url = toUrl(typeof given === "string" ? { path: given } : given);
  return { ...w, partner: url ? { ...partner, image: url } : partner };
};

export const itemOf = ({ id, businessId, businessSlug, name, description, shortDescription, brand, highlights, specs, includes, includeMedia, terms, packSize, price, priceType, unit, measureMin, measureStep, localOnly, blockedCountries, section, availability, stockLeft, variants, imagePaths, videoPaths, mediaPaths, createdAt, hasOptions, optionCount, priceRange, delivery, notices, gallery, brandPage, worksWith, pictureUrl = pathUrl }) => {
  // A photo's id is its database id when the card carries one (`media` entries have it). An option value points at a photo by that id
  // (`mediaId`), so it has to survive here; the counting names i1, i2 are only for older data that has no ids.
  const realIds = (kind) => (Array.isArray(mediaPaths) ? mediaPaths.filter((m) => m?.path && m.kind === kind).map((m) => (typeof m.id === "string" && m.id ? m.id : null)) : []);
  const imageIds = realIds("image");
  const videoIds = realIds("video");
  const images = (imagePaths ?? []).map((path, index) => ({ id: imageIds.length === (imagePaths ?? []).length && imageIds[index] ? imageIds[index] : `i${index + 1}`, url: mediaUrl(path), caption: name }));
  const videos = (videoPaths ?? []).map((path, index) => ({ id: videoIds.length === (videoPaths ?? []).length && videoIds[index] ? videoIds[index] : `v${index + 1}`, url: mediaUrl(path), caption: name }));
  // One ordered list of photos and videos, as the seller arranged them (the database's shared sequence). The ids match images[] and
  // videos[]. Without it (older cards) the photos come first, then the videos. A video has no poster picture yet, so none is set.
  const sequence = Array.isArray(mediaPaths) ? mediaPaths : [...(imagePaths ?? []).map((path) => ({ path, kind: "image" })), ...(videoPaths ?? []).map((path) => ({ path, kind: "video" }))];
  let photoN = 0;
  let videoN = 0;
  const media = sequence
    .filter((m) => m?.path && (m.kind === "image" || m.kind === "video"))
    .map((m) => {
      const n = m.kind === "video" ? ++videoN : ++photoN;
      return { id: typeof m.id === "string" && m.id ? m.id : m.kind === "video" ? `v${n}` : `i${n}`, kind: m.kind, url: mediaUrl(m.path), caption: name };
    });
  return {
    id,
    businessId,
    businessSlug,
    name,
    description: description ?? "",
    shortDescription: textOf(shortDescription) || shorten(typeof description === "string" ? description : ""),
    brand: textOf(brand) || null,
    highlights: highlightsOf(highlights),
    includes: listOf(includes),
    // One photo per "What's included" line, or null (migration 0137). Only when at least one line has a photo.
    ...(Array.isArray(includeMedia) && includeMedia.some((p) => typeof p === "string" && p) ? { includePhotos: listOf(includes).map((_, i) => (typeof includeMedia[i] === "string" && includeMedia[i] ? mediaUrl(includeMedia[i]) : null)) } : {}),
    terms: textOf(terms),
    // Page sections the seller sets (migration 0138): delivery for this item (null = the shop's), notes, the gallery and From the brand.
    deliveryOverride: delivery && typeof delivery === "object" && ["custom", "none"].includes(delivery.mode) ? delivery : null,
    notices: cleanNotices(notices),
    galleryImages: sectionGalleryOf(gallery, pictureUrl),
    brandPage: brandPageOf(brandPage, pictureUrl),
    worksWith: cleanWorksWith(partnerPictureOf(worksWith, pictureUrl)),
    duration: null,
    term: null,
    packSize: textOf(packSize) || null,
    imageUrl: images[0]?.url ?? null,
    images,
    videos,
    media,
    regularPrice: Number.isFinite(price) ? price : null,
    priceType: priceType ?? "fixed",
    unit: unit ?? null,
    ...(localOnly === true ? { localOnly: true } : {}),
    ...(Array.isArray(blockedCountries) && blockedCountries.length ? { blockedCountries } : {}),
    ...(measureMin != null && measureStep != null ? { measureMin: Number(measureMin), measureStep: Number(measureStep) } : {}),
    status: "listed",
    unlistReason: null,
    kind: "product",
    section: section ?? null,
    availability: availability ?? "available",
    // How many are left, only when the seller counts stock, it is running low, and they chose to say so.
    stockLeft: Number.isInteger(stockLeft) && stockLeft > 0 ? stockLeft : null,
    variants: variantsOf(variants),
    specs: specsOf(specs),
    createdAt,
    // Migration 0096: the item has option axes, and its combinations are priced between priceRange.min and priceRange.max.
    ...(hasOptions ? { hasOptions: true } : {}),
    ...(hasOptions && Number.isInteger(optionCount) && optionCount > 0 ? { optionCount } : {}),
    ...(priceRange ? { priceRange } : {})
  };
};

/** The price a list card shows: the running flash sale's (lowest flash price), else the regular price; "From" when combinations differ. */
export const cardPricing = (item, entry) => {
  if (entry?.pricing) {
    const range = item.priceRange;
    return range && !entry.pricing.hasRange ? { ...entry.pricing, hasRange: true, priceMin: entry.pricing.salePrice < entry.pricing.regularPrice ? entry.pricing.salePrice : range.min, priceMax: range.max } : entry.pricing;
  }
  return Number.isFinite(item.regularPrice) ? pricingOf(item.regularPrice, item.regularPrice, item.priceType, item.unit, [], undefined, item.priceRange ?? null) : null;
};

export const cardOfFlash = (row, origin) => ({
  id: row.business_id,
  slug: row.business_slug,
  name: row.business_name,
  categoryId: row.business_category_id,
  townSlug: slugify(row.business_town ?? ""),
  logo: mediaUrl(row.business_logo_path),
  verified: row.business_verification_level === "verified",
  townName: row.business_town ?? "",
  lat: row.business_lat,
  lng: row.business_lng,
  delivery: row.business_delivery ?? null,
  phone: row.business_phone,
  whatsapp: row.business_whatsapp,
  ...statusCard(row.business_hours, row.business_exceptions, row.business_timezone),
  distanceKm: distanceFrom(origin, row.business_lat, row.business_lng)
});

export const cardOfBusiness = (row, origin) => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  categoryId: row.category_id,
  townSlug: slugify(row.town ?? ""),
  logo: mediaUrl(row.logo_path),
  verified: row.verification_level === "verified",
  townName: row.town ?? "",
  lat: row.lat,
  lng: row.lng,
  delivery: row.delivery ?? null,
  phone: row.phone,
  whatsapp: row.whatsapp,
  ...statusCard(row.hours, row.exceptions, row.timezone),
  distanceKm: distanceFrom(origin, row.lat, row.lng)
});

export const entryOf = (source, { origin = null, now }) => {
  const row = flashRowInKes(source); // a USD shop's amounts, in shillings
  const regularPrice = Number(row.regular_price);
  const salePrice = Number(row.sale_price);
  const endsAt = new Date(row.ends_at).toISOString();
  const startsAt = new Date(row.starts_at).toISOString();
  const item = itemOf({
    id: row.item_id,
    businessId: row.business_id,
    businessSlug: row.business_slug,
    name: row.item_name,
    description: row.item_description,
    price: regularPrice,
    priceType: row.item_price_type,
    unit: row.item_unit,
    section: row.item_section,
    availability: row.item_availability,
    imagePaths: row.item_image_path ? [row.item_image_path] : [],
    createdAt: startsAt
  });
  return {
    sale: {
      id: row.id,
      businessId: row.business_id,
      itemId: row.item_id,
      headline: row.headline ?? null,
      startsAt,
      endsAt,
      discount: { type: row.discount_type, value: Number(row.discount_value) },
      variantOverrides: Array.isArray(row.variant_overrides) ? row.variant_overrides : [],
      quantityNote: row.quantity_note ?? null,
      afterEnd: "keep",
      status: "live",
      endedAt: null,
      endedReason: null,
      createdAt: startsAt,
      updatedAt: startsAt
    },
    item,
    pricing: pricingOf(regularPrice, salePrice, row.item_price_type, row.item_unit),
    business: cardOfFlash(row, origin),
    remainingMs: Math.max(0, Date.parse(endsAt) - now)
  };
};

export const flashParts = (entry, now) => ({
  sale: entry.sale,
  pricing: entry.pricing,
  remainingMs: Math.max(0, Date.parse(entry.sale.endsAt) - now)
});

// Gallery photos, team members and class slots come from their own public views (see getBusiness).
export const galleryOf = (rows) =>
  (rows ?? []).map((r) => {
    const side = r.pair_role === "before" ? "Before" : r.pair_role === "after" ? "After" : null;
    return { id: r.id, url: mediaUrl(r.path), caption: [r.caption, side].filter(Boolean).join(" · ") || "Shop photo", pairId: r.pair_id ?? null, pairRole: r.pair_role ?? null };
  }).filter((p) => p.url);
export const teamOf = (rows, services = []) =>
  (rows ?? []).map((r) => ({
    id: r.id, name: r.name, role: r.role ?? null, specialties: r.specialties ?? [], photoUrl: mediaUrl(r.photo_path), socials: r.socials ?? {},
    services: (r.item_ids ?? []).map((id) => services.find((svc) => svc.id === id)?.name).filter(Boolean)
  }));
export const timetableOf = (rows, team = []) =>
  (rows ?? []).map((r) => ({
    id: r.id, day: r.day_of_week, start: String(r.start_time).slice(0, 5), end: String(r.end_time).slice(0, 5), name: r.class_name,
    trainer: team.find((t) => t.id === r.staff_id)?.name ?? null
  }));
// The few seller settings the public page honours. Anything missing means "use the default".
export const shopSettingsOf = (value) => ({
  whatsappGreeting: typeof value?.whatsapp_greeting === "string" ? value.whatsapp_greeting : null,
  showClosesChip: value?.show_closes_chip !== false,
  partialClosureMessage: typeof value?.partial_closure_message === "string" ? value.partial_closure_message : null
});

export const businessOf = (row, { category, services, origin = null, gallery = [], team = [], timetable = [] }) => {
  const hours = row.hours && typeof row.hours === "object" ? row.hours : {};
  const exceptions = exceptionsOf(row.exceptions);
  const timezone = row.timezone ?? BUSINESS_TIME_ZONE;
  const status = statusFor(hours, exceptions, timezone, shopperZone());
  let today = null;
  try {
    today = todayHours(hours, undefined, timezone);
  } catch {
    today = null;
  }
  return {
    id: row.id,
    slug: row.slug,
    shortcode: row.slug,
    name: row.name,
    tagline: row.tagline ?? "",
    description: row.description ?? "",
    categoryId: row.category_id,
    category: category ?? null,
    county: row.county ?? "",
    area: row.town ?? "",
    townSlug: slugify(row.town ?? ""),
    address: row.address ?? "",
    lat: row.lat,
    lng: row.lng,
    phone: row.phone,
    whatsapp: row.whatsapp,
    email: null,
    socials: row.socials ?? {},
    hours,
    exceptions,
    timezone,
    tags: row.tags ?? [],
    plan: row.plan_key,
    verified: row.verification_level === "verified",
    hue: 210,
    rating: 0,
    reviewCount: 0,
    productCount: Number.isInteger(row.product_count) && row.product_count >= 0 ? row.product_count : countOf(services?.length),
    coverUrl: mediaUrl(row.cover_path),
    heroVideoUrl: row.hero_video_path ? mediaUrl(row.hero_video_path) : null,
    logoUrl: mediaUrl(row.logo_path),
    announcement: row.announcement ?? "",
    returnsPolicy: row.returns_policy ?? "",
    gallery,
    team,
    timetable,
    shopSettings: shopSettingsOf(row.shop_settings),
    offers: [],
    attributes: {},
    services,
    createdAt: row.created_at,
    closesAt: status.closesAt,
    opensAt: status.opensAt,
    openStatus: status,
    planFeatures: PLAN_FEATURES[row.plan_key] ?? PLAN_FEATURES.standard,
    isOpen: status.isOpen,
    statusLine: status.line,
    todayHours: today,
    distanceKm: distanceFrom(origin, row.lat, row.lng)
  };
};

export const serviceOf = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description ?? "",
  priceKes: num(row.price),
  priceType: row.price_type,
  unit: row.unit ?? null,
  section: row.section ?? null,
  brand: typeof row.brand === "string" && row.brand.trim() ? row.brand.trim() : null,
  createdAt: row.created_at ?? null,
  departmentId: row.department_id ?? null,
  status: "listed",
  availability: row.availability,
  stockLeft: Number.isInteger(row.stock_left) && row.stock_left > 0 ? row.stock_left : null,
  imageUrl: mediaUrl(row.image_paths?.[0]),
  ...(row.has_options === true ? { hasOptions: true } : {}),
  ...(row.has_options === true && Number.isInteger(row.option_count) && row.option_count > 0 ? { optionCount: row.option_count } : {}),
  ...(rangeOfRow(row) ? { priceRange: rangeOfRow(row) } : {})
});

// The business fields every item card carries (the home grid, Similar items, the Saved drawer): one shape, so a card looks and behaves the same
// wherever it is drawn. `row` is a public_businesses row.
export const cardBusinessOf = (row, { featured = false } = {}) => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  verified: row.verification_level === "verified",
  featured,
  categoryId: row.category_id,
  town: row.town ?? "",
  county: row.county ?? "",
  ...statusCard(row.hours, row.exceptions, row.timezone)
});
