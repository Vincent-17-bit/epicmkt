// Pure helpers for link previews and the sitemap. No network, no framework: the edge handlers in ../preview.js and
// ../sitemap.js do the fetching and call these. Kept apart so they can be unit tested.

import { imageUrl } from "../../../shared/src/seller/images.js";
import { focusMediaId } from "../../../shared/src/options/optionPhotos.js";
import { choiceFromParam, choiceLabel } from "../../../shared/src/options/selection.js";
import { variantForChoice } from "../../../shared/src/options/dependent.js";

export const BRAND = "EpicMKT";
export const DEFAULT_DESCRIPTION =
  "Find local businesses near you, anywhere in the world: barbershops, pharmacies, restaurants, repair shops, gyms and more. Call, WhatsApp or get directions in one tap.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value) => UUID.test(String(value ?? ""));

export const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const squash = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

export function clip(text, max = 160) {
  const clean = squash(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, "")}…`;
}

export const kes = (amount) => `KES ${Number(amount).toLocaleString("en-US")}`;

// Link previews (WhatsApp, Facebook, Google) show a picture of roughly this width, so ask Cloudinary for exactly that instead of the 4K master.
const PREVIEW_WIDTH = 1200;
// An item's link asks for a small picture, which WhatsApp draws as a thumbnail beside the name instead of a large banner.
const THUMB_WIDTH = 300;
// Always a small square JPEG: "automatic format" can hand a chat app a type it does not draw, and a big file is dropped. The whole product
// is kept, on white. Pictures not on Cloudinary are left as they are.
const chatThumb = (url) => String(url).replace(/(\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)[^/]+\//, `$1f_jpg,q_auto:good,c_pad,b_white,w_${THUMB_WIDTH},h_${THUMB_WIDTH}/`);

// A stored picture as an absolute url: Cloudinary for new pictures, the Supabase bucket for older ones (see shared/src/seller/images.js).
export function mediaUrl(supabaseUrl, path, cloudName) {
  if (!path) return null;
  return imageUrl(path, { cloudName, supabaseUrl, width: PREVIEW_WIDTH });
}

const absolute = (origin, url) => (!url ? null : /^https?:\/\//i.test(url) ? url : `${origin}${url.startsWith("/") ? "" : "/"}${url}`);

export function variantImagePath({ options, param, media }) {
  const axes = Array.isArray(options?.options) ? options.options : [];
  const variants = Array.isArray(options?.optionVariants) ? options.optionVariants : [];
  const choice = choiceFromParam(axes, param);
  if (axes.length === 0 || Object.keys(choice).length === 0) return null;
  const id = focusMediaId({ axes, variant: variantForChoice(axes, variants, choice), choice });
  if (!id) return null;
  const hit = (Array.isArray(media) ? media : []).find((m) => m?.kind === "image" && m.id === id);
  return hit?.path ?? null;
}

// The words for the option a link names ("Pure orange", "Blue / 256 GB"), when it names one whole combination that exists; "" otherwise.
// The share card says it in its title, so a message about the pure orange juice shows the pure orange juice.
export function variantLabel({ options, param }) {
  const axes = Array.isArray(options?.options) ? options.options : [];
  const variants = Array.isArray(options?.optionVariants) ? options.optionVariants : [];
  const choice = choiceFromParam(axes, param);
  if (axes.length === 0 || Object.keys(choice).length !== axes.length) return "";
  const variant = variantForChoice(axes, variants, choice);
  if (!variant) return "";
  return String(variant.label || choiceLabel(axes, choice) || "").trim();
}

// The chosen option's own price (its sale price when lower), or null. The card under a message shows what that option costs.
export function variantPrice({ options, param }) {
  const axes = Array.isArray(options?.options) ? options.options : [];
  const choice = choiceFromParam(axes, param);
  if (axes.length === 0 || Object.keys(choice).length !== axes.length) return null;
  const v = variantForChoice(axes, Array.isArray(options.optionVariants) ? options.optionVariants : [], choice);
  const price = Number(v?.price);
  if (!(price > 0)) return null;
  const sale = Number(v.salePrice);
  return sale > 0 && sale < price ? sale : price;
}

export function priceLine(item, currency = "KES") {
  if (!item || item.price === null || item.price === undefined) return item?.price_type === "free" ? "Free" : "";
  const money = (n) => (currency === "USD" ? `USD ${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : kes(n));
  const price = Number(item.price);
  if (!Number.isFinite(price)) return "";
  if (item.price_type === "from") return `From ${money(price)}`;
  if (item.price_type === "range" && item.price_max != null) return `${money(price)} to ${money(item.price_max)}`;
  if (item.price_type === "contact") return "";
  return money(price);
}

const where = (business) => [business.town, business.county].filter(Boolean).join(", ");

// One object describing everything the head needs. `business` and `item` are rows of public_businesses / public_items.
// `variantPath` is the stored picture of the option the link names (its own photo, if it has one); `variantName` and `variantParam` say which option
// that is. The picture is that option's, else the item's first picture, else the shop's cover, else the site icon. With an option named, the card
// title and picture text say it, and og:url is that option's own address (canonical stays the item's, so search engines see one page).
export function buildMeta({ origin, supabaseUrl, cloudName = "", business, item = null, categoryName = "", variantPath = null, variantName = "", variantParam = "" }) {
  const home = `${origin}/`;
  const fallbackImage = `${origin}/icon-512.png`;
  const place = where(business);

  if (item) {
    const canonical = `${origin}/b/${business.slug}/i/${encodeURIComponent(item.id)}`;
    const named = variantName && variantParam ? `${item.name} (${variantName})` : item.name;
    const shareUrl = variantName && variantParam ? `${canonical}?v=${encodeURIComponent(variantParam)}` : canonical;
    const image = mediaUrl(supabaseUrl, variantPath, cloudName) ?? mediaUrl(supabaseUrl, item.image_paths?.[0], cloudName) ?? mediaUrl(supabaseUrl, business.cover_path, cloudName) ?? mediaUrl(supabaseUrl, business.logo_path, cloudName) ?? fallbackImage;
    const currency = business.currency === "USD" ? "USD" : "KES";
    const price = priceLine(item, currency);
    const about = item.short_description || item.description;
    const lead = [price, about ? clip(about, 110) : ""].filter(Boolean).join(". ");
    const tail = `${business.name}${place ? ` in ${place}` : ""}`;
    const description = clip(lead ? `${lead.replace(/[.\s]+$/, "")}. Available at ${tail}.` : `${item.name} at ${tail}. Call or WhatsApp on ${BRAND}.`, 200);
    const seller = { "@type": "LocalBusiness", name: business.name, url: `${origin}/b/${business.slug}` };
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: item.name,
      url: canonical,
      ...(item.description ? { description: clip(item.description, 500) } : {}),
      ...(item.image_paths?.length ? { image: item.image_paths.map((p) => mediaUrl(supabaseUrl, p, cloudName)).filter(Boolean) } : {}),
      brand: { "@type": "Brand", name: business.name },
      ...(item.price !== null && item.price !== undefined && ["fixed", "from"].includes(item.price_type) && Number.isFinite(Number(item.price))
        ? {
            offers: {
              "@type": "Offer",
              url: canonical,
              priceCurrency: currency,
              price: Number(item.price),
              availability: ["unavailable", "out_of_stock"].includes(item.availability) ? "https://schema.org/OutOfStock" : item.availability === "limited_stock" ? "https://schema.org/LimitedAvailability" : "https://schema.org/InStock",
              seller
            }
          }
        : {})
    };
    return { title: `${named} | ${business.name} | ${BRAND}`, description, canonical, shareUrl, image: chatThumb(image), compact: true, cardTitle: named, cardText: [price, business.name].filter(Boolean).join(" · "), imageAlt: named, type: "product", jsonLd, noindex: false };
  }

  const canonical = `${origin}/b/${business.slug}`;
  const image = mediaUrl(supabaseUrl, business.cover_path, cloudName) ?? mediaUrl(supabaseUrl, business.logo_path, cloudName) ?? fallbackImage;
  const about = business.tagline || business.description;
  const description = about
    ? clip(about, 200)
    : clip(`${business.name}${categoryName ? `, ${categoryName.toLowerCase()}` : ""}${place ? ` in ${place}` : ""}. Call, WhatsApp or get directions on ${BRAND}.`, 200);
  const sameAs = Object.values(business.socials ?? {}).filter((v) => typeof v === "string" && /^https?:\/\//i.test(v));
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: business.name,
    url: canonical,
    ...(description ? { description } : {}),
    ...(image !== fallbackImage ? { image } : {}),
    ...(business.phone ? { telephone: business.phone } : {}),
    ...(business.address || business.town || business.county
      ? { address: { "@type": "PostalAddress", ...(business.address ? { streetAddress: business.address } : {}), ...(business.town ? { addressLocality: business.town } : {}), ...(business.county ? { addressRegion: business.county } : {}), ...(/^[A-Za-z]{2}$/.test(String(business.country ?? "")) ? { addressCountry: String(business.country).toUpperCase() } : {}) } }
      : {}),
    ...(Number.isFinite(Number(business.lat)) && Number.isFinite(Number(business.lng)) && business.lat !== null && business.lng !== null
      ? { geo: { "@type": "GeoCoordinates", latitude: Number(business.lat), longitude: Number(business.lng) } }
      : {}),
    ...(sameAs.length ? { sameAs } : {})
  };
  const title = [business.name, categoryName].filter(Boolean).join(" | ");
  return { title: `${title} | ${BRAND}`, description, canonical, image, imageAlt: business.name, type: "website", jsonLd, noindex: false };
}

export const notFoundMeta = ({ origin }) => ({
  title: `Page not found | ${BRAND}`,
  description: DEFAULT_DESCRIPTION,
  canonical: `${origin}/`,
  image: `${origin}/icon-512.png`,
  imageAlt: BRAND,
  type: "website",
  jsonLd: null,
  noindex: true
});

export function headTags(meta) {
  const tags = [
    `<link rel="canonical" href="${esc(meta.canonical)}" />`,
    `<meta property="og:site_name" content="${BRAND}" />`,
    `<meta property="og:type" content="${esc(meta.type)}" />`,
    `<meta property="og:title" content="${esc(meta.cardTitle ?? meta.title)}" />`,
    `<meta property="og:description" content="${esc(meta.cardText ?? meta.description)}" />`,
    `<meta property="og:url" content="${esc(meta.shareUrl ?? meta.canonical)}" />`,
    `<meta property="og:image" content="${esc(meta.image)}" />`,
    `<meta property="og:image:alt" content="${esc(meta.imageAlt)}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta name="twitter:card" content="${meta.compact ? "summary" : "summary_large_image"}" />`,
    `<meta name="twitter:title" content="${esc(meta.title)}" />`,
    `<meta name="twitter:description" content="${esc(meta.description)}" />`,
    `<meta name="twitter:image" content="${esc(meta.image)}" />`
  ];
  if (meta.noindex) tags.push(`<meta name="robots" content="noindex" />`);
  // "<" is escaped so a seller's text can never close the script tag.
  if (meta.jsonLd) tags.push(`<script type="application/ld+json" id="preview-jsonld">${JSON.stringify(meta.jsonLd).replace(/</g, "\\u003c")}</script>`);
  return tags.join("\n    ");
}

// Takes the built index.html and returns it with this page's title, description and share tags in the head.
export function injectHead(html, meta) {
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(meta.title)}</title>`)
    .replace(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${esc(meta.description)}" />`);
  // Drop any share tags the shell already carries so crawlers never see two of them.
  out = out.replace(/<link\s+rel="canonical"[^>]*>/gi, "").replace(/<meta\s+(?:property="og:|name="twitter:)[^>]*>/gi, "");
  // A noindex page must not also carry the shell's "index, follow", or crawlers see two answers.
  if (meta.noindex) out = out.replace(/<meta\s+name="robots"[^>]*>/gi, "");
  return out.replace(/<\/head>/i, `    ${headTags(meta)}\n  </head>`);
}

const XML = (value) => esc(value);

export const SITEMAP_LIMIT = 50000;

export const STATIC_PATHS = ["/", "/flash", "/offers", "/featured", "/sell", "/pricing", "/seller-guide", "/become-a-seller", "/categories", "/about", "/contact", "/help", "/faq", "/how-it-works", "/report-a-problem", "/suggest-a-business", "/privacy", "/terms", "/cookies"];

const day = (value) => {
  const time = Date.parse(value ?? "");
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
};

// businesses: [{ id, slug, created_at }], items: [{ id, business_id, created_at }]. Items of a business that is not in the
// list are skipped, so a hidden store never leaks through its items.
export function buildSitemap({ origin, businesses, items, categoryIds = [] }) {
  const slugOf = new Map(businesses.map((b) => [b.id, b.slug]));
  const entries = [
    ...STATIC_PATHS.map((path) => ({ loc: path === "/" ? `${origin}/` : `${origin}${path}` })),
    ...categoryIds.map((id) => ({ loc: `${origin}/c/${encodeURIComponent(id)}` })),
    ...businesses.filter((b) => b.slug).map((b) => ({ loc: `${origin}/b/${b.slug}`, lastmod: day(b.created_at) })),
    ...items.filter((i) => slugOf.get(i.business_id)).map((i) => ({ loc: `${origin}/b/${slugOf.get(i.business_id)}/i/${encodeURIComponent(i.id)}`, lastmod: day(i.created_at) }))
  ].slice(0, SITEMAP_LIMIT);
  const body = entries.map((e) => `  <url><loc>${XML(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ""}</url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export const llmsTxt = (origin) =>
  `# EpicMKT

> Find local businesses near you, anywhere in the world: barbershops, pharmacies, restaurants, repair shops, gyms and more. Shoppers call, WhatsApp or get directions straight from a business page.

## Browse

- [Home](${origin}/): categories, flash sales and featured businesses
- [Flash sales](${origin}/flash): time-limited deals from local businesses
- [Offers](${origin}/offers): current offers
- [Featured businesses](${origin}/featured): hand-picked local businesses

## About EpicMKT

- [Categories](${origin}/categories)
- [About](${origin}/about)
- [How it works](${origin}/how-it-works)
- [FAQ](${origin}/faq)
- [Contact](${origin}/contact)
- [Pricing for sellers](${origin}/pricing)

## Optional

- [Sitemap](${origin}/sitemap.xml)
- [Privacy](${origin}/privacy)
- [Terms](${origin}/terms)
`;

export const ardManifest = () => ({ specVersion: "0.91", entries: [] });

export const robotsTxt = (origin) =>
  `User-agent: *\nAllow: /\nDisallow: /seller/\nDisallow: /admin/\nDisallow: /search\nDisallow: /s/\nDisallow: /offline\nDisallow: /become-a-seller/status\nDisallow: /preview/\n\nSitemap: ${origin}/sitemap.xml\n`;
