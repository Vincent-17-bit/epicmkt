import { describe, expect, it } from "vitest";
import { buildMeta, buildSitemap, clip, esc, headTags, injectHead, isUuid, kes, notFoundMeta, priceLine, robotsTxt, variantImagePath, variantLabel, llmsTxt, ardManifest } from "./meta.js";

const origin = "https://epicmkt.example";
const supabaseUrl = "https://x.supabase.co";
const ID = "11111111-1111-4111-8111-111111111111";
const BID = "22222222-2222-4222-8222-222222222222";

const business = {
  id: BID,
  slug: "fade-kings",
  name: "Fade Kings Barbershop",
  category_id: "barbershop",
  tagline: "Sharp cuts, fair prices",
  description: "Long description",
  phone: "+254700000000",
  socials: { instagram: "https://instagram.com/fadekings", note: "not a url" },
  county: "Kisumu",
  town: "Maseno",
  address: "Main Street",
  lat: -0.0053,
  lng: 34.6,
  logo_path: `${BID}/logo.webp`,
  cover_path: `${BID}/cover.webp`
};
const item = { id: ID, business_id: BID, name: "Skin fade", description: "A clean skin fade.", price: 500, price_max: null, price_type: "fixed", availability: "available", image_paths: [`${BID}/fade.webp`] };

const shell = `<!doctype html><html><head>
    <meta name="description" content="old" />
    <meta property="og:title" content="old title" />
    <meta name="twitter:card" content="summary" />
    <title>EpicMKT: Find local businesses in Kenya</title>
  </head><body><div id="root"></div></body></html>`;

describe("item share description", () => {
  it("prefers the short description and falls back to the description", () => {
    const base = { id: ID, business_id: BID, name: "Skin fade", price: 500, price_max: null, price_type: "fixed", availability: "available", image_paths: [] };
    const withShort = buildMeta({ origin: "https://epicmkt.test", supabaseUrl: "https://s.test", business, item: { ...base, short_description: "Crisp and quick", description: "Long words here." } });
    expect(withShort.description).toContain("Crisp and quick");
    expect(withShort.description).not.toContain("Long words");
    const fallback = buildMeta({ origin: "https://epicmkt.test", supabaseUrl: "https://s.test", business, item: { ...base, short_description: "", description: "Long words here." } });
    expect(fallback.description).toContain("Long words here");
  });
});

describe("helpers", () => {
  it("escapes everything that could break out of an attribute", () => {
    expect(esc(`a"b<c>&'`)).toBe("a&quot;b&lt;c&gt;&amp;&#39;");
  });
  it("clips on a word boundary and collapses whitespace", () => {
    expect(clip("one   two\nthree", 50)).toBe("one two three");
    expect(clip("alpha beta gamma delta epsilon", 20)).toBe("alpha beta gamma…");
  });
  it("recognises uuids only", () => {
    expect(isUuid(ID)).toBe(true);
    expect(isUuid("fade")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
  it("formats prices by type", () => {
    expect(kes(1500)).toBe("KES 1,500");
    expect(priceLine({ price: 500, price_type: "fixed" })).toBe("KES 500");
    expect(priceLine({ price: 500, price_type: "from" })).toBe("From KES 500");
    expect(priceLine({ price: 500, price_max: 900, price_type: "range" })).toBe("KES 500 to KES 900");
    expect(priceLine({ price: null, price_type: "free" })).toBe("Free");
    expect(priceLine({ price: null, price_type: "contact" })).toBe("");
  });
});

describe("buildMeta for a business", () => {
  const meta = buildMeta({ origin, supabaseUrl, business, categoryName: "Barbershop" });
  it("titles, describes and points at the canonical url", () => {
    expect(meta.title).toBe("Fade Kings Barbershop | Barbershop | EpicMKT");
    expect(meta.description).toBe("Sharp cuts, fair prices");
    expect(meta.canonical).toBe(`${origin}/b/fade-kings`);
  });
  it("prefers the cover, then the logo, then the site icon", () => {
    expect(meta.image).toBe(`${supabaseUrl}/storage/v1/object/public/seller-media/${BID}/cover.webp`);
    expect(buildMeta({ origin, supabaseUrl, business: { ...business, cover_path: null } }).image).toContain("logo.webp");
    expect(buildMeta({ origin, supabaseUrl, business: { ...business, cover_path: null, logo_path: null } }).image).toBe(`${origin}/icon-512.png`);
  });
  it("writes a description when the store has no tagline or text", () => {
    const bare = buildMeta({ origin, supabaseUrl, business: { ...business, tagline: "", description: "" }, categoryName: "Barbershop" });
    expect(bare.description).toBe("Fade Kings Barbershop, barbershop in Maseno, Kisumu. Call, WhatsApp or get directions on EpicMKT.");
  });
  it("emits LocalBusiness JSON-LD with only real urls in sameAs", () => {
    expect(meta.jsonLd["@type"]).toBe("LocalBusiness");
    expect(meta.jsonLd.telephone).toBe("+254700000000");
    expect(meta.jsonLd.sameAs).toEqual(["https://instagram.com/fadekings"]);
    expect(meta.jsonLd.geo.latitude).toBe(-0.0053);
    // The country is the shop's own, never a guess: none recorded, none claimed.
    expect(meta.jsonLd.address).not.toHaveProperty("addressCountry");
    const jp = buildMeta({ origin, supabaseUrl, business: { ...business, country: "jp" } });
    expect(jp.jsonLd.address.addressCountry).toBe("JP");
  });
  it("leaves out geo when the store has no coordinates", () => {
    const noGeo = buildMeta({ origin, supabaseUrl, business: { ...business, lat: null, lng: null } });
    expect(noGeo.jsonLd.geo).toBeUndefined();
  });
});

describe("buildMeta for an item", () => {
  const meta = buildMeta({ origin, supabaseUrl, business, item, categoryName: "Barbershop" });
  it("uses the item as the page", () => {
    expect(meta.title).toBe("Skin fade | Fade Kings Barbershop | EpicMKT");
    expect(meta.canonical).toBe(`${origin}/b/fade-kings/i/${ID}`);
    expect(meta.image).toContain("fade.webp");
    expect(meta.type).toBe("product");
  });
  it("puts the price and the store in the description", () => {
    expect(meta.description).toBe("KES 500. A clean skin fade. Available at Fade Kings Barbershop in Maseno, Kisumu.");
  });
  it("still reads well when the item has no description or price", () => {
    const bare = buildMeta({ origin, supabaseUrl, business, item: { ...item, description: "", price: null, price_type: "contact" } });
    expect(bare.description).toBe("Skin fade at Fade Kings Barbershop in Maseno, Kisumu. Call or WhatsApp on EpicMKT.");
  });
  it("falls back to the store picture when the item has none", () => {
    expect(buildMeta({ origin, supabaseUrl, business, item: { ...item, image_paths: [] } }).image).toContain("cover.webp");
  });
  it("emits an Offer only for priced fixed or from items", () => {
    expect(meta.jsonLd.offers.price).toBe(500);
    expect(meta.jsonLd.offers.priceCurrency).toBe("KES");
    expect(buildMeta({ origin, supabaseUrl, business, item: { ...item, price_type: "contact", price: null } }).jsonLd.offers).toBeUndefined();
    expect(buildMeta({ origin, supabaseUrl, business, item: { ...item, price_type: "range", price_max: 900 } }).jsonLd.offers).toBeUndefined();
  });
  it("marks unavailable items out of stock", () => {
    expect(buildMeta({ origin, supabaseUrl, business, item: { ...item, availability: "unavailable" } }).jsonLd.offers.availability).toBe("https://schema.org/OutOfStock");
  });
});

describe("injectHead", () => {
  const out = injectHead(shell, buildMeta({ origin, supabaseUrl, business, item }));
  it("replaces the title and description", () => {
    expect(out).toContain("<title>Skin fade | Fade Kings Barbershop | EpicMKT</title>");
    expect(out).not.toContain('content="old"');
    expect(out.match(/<title>/g)).toHaveLength(1);
    expect(out.match(/name="description"/g)).toHaveLength(1);
  });
  it("replaces share tags instead of duplicating them", () => {
    expect(out).not.toContain("old title");
    expect(out.match(/property="og:title"/g)).toHaveLength(1);
    expect(out.match(/name="twitter:card"/g)).toHaveLength(1);
    expect(out).toContain('name="twitter:card" content="summary"');
  });
  it("adds a canonical link, the image and JSON-LD inside the head", () => {
    const head = out.slice(0, out.indexOf("</head>"));
    expect(head).toContain(`<link rel="canonical" href="${origin}/b/fade-kings/i/${ID}" />`);
    expect(head).toContain('property="og:image"');
    expect(head).toContain('type="application/ld+json"');
    expect(out).toContain('<div id="root"></div>');
  });
  it("cannot be broken by seller text", () => {
    const evil = buildMeta({ origin, supabaseUrl, business: { ...business, name: `</title><script>alert(1)</script>` } });
    const page = injectHead(shell, evil);
    expect(page).not.toContain("<script>alert(1)</script>");
    const ld = headTags(evil).match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1];
    expect(ld).not.toContain("<");
    expect(JSON.parse(ld).name).toBe("</title><script>alert(1)</script>");
  });
});

describe("notFoundMeta", () => {
  it("is noindex with no JSON-LD", () => {
    const page = injectHead(shell, notFoundMeta({ origin }));
    expect(page).toContain('<meta name="robots" content="noindex" />');
    expect(page).not.toContain("ld+json");
  });
});

describe("buildSitemap", () => {
  const xml = buildSitemap({
    origin,
    businesses: [{ id: BID, slug: "fade-kings", created_at: "2026-09-01T10:00:00Z" }],
    items: [
      { id: ID, business_id: BID, created_at: "2026-09-02T10:00:00Z" },
      { id: "orphan", business_id: "hidden-business", created_at: "2026-09-02T10:00:00Z" }
    ],
    categoryIds: ["barbershop"]
  });
  it("lists static pages, categories, stores and items", () => {
    expect(xml).toContain(`<loc>${origin}/</loc>`);
    expect(xml).toContain(`<loc>${origin}/flash</loc>`);
    expect(xml).toContain(`<loc>${origin}/c/barbershop</loc>`);
    expect(xml).toContain(`<loc>${origin}/b/fade-kings</loc><lastmod>2026-09-01</lastmod>`);
    expect(xml).toContain(`<loc>${origin}/b/fade-kings/i/${ID}</loc><lastmod>2026-09-02</lastmod>`);
  });
  it("skips items whose store is not listed", () => {
    expect(xml).not.toContain("orphan");
  });
  it("is well formed xml", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain("</urlset>");
  });
  it("escapes ampersands in urls", () => {
    const odd = buildSitemap({ origin, businesses: [{ id: "a", slug: "a&b", created_at: null }], items: [], categoryIds: [] });
    expect(odd).toContain("/b/a&amp;b</loc>");
  });
});

describe("robotsTxt", () => {
  it("points at this deployment's sitemap and keeps the seller and admin apps out", () => {
    const txt = robotsTxt(origin);
    expect(txt).toContain(`Sitemap: ${origin}/sitemap.xml`);
    expect(txt).toContain("Disallow: /seller/");
    expect(txt).toContain("Disallow: /admin/");
  });
});

describe("llmsTxt", () => {
  it("opens with an H1, links back to this deployment and lists the sitemap", () => {
    const txt = llmsTxt(origin);
    expect(txt.startsWith("# EpicMKT\n")).toBe(true);
    expect(txt).toContain(`](${origin}/flash)`);
    expect(txt).toContain(`[Sitemap](${origin}/sitemap.xml)`);
  });
});

describe("ardManifest", () => {
  it("is an entries array every agent catalogue reader accepts", () => {
    expect(ardManifest()).toEqual({ specVersion: "0.91", entries: [] });
  });
});

describe("pictures stored in Cloudinary", () => {
  const cloudName = "demo";
  const photo = `${BID}/20000000-0000-0000-0000-0000000000c1/30000000-0000-0000-0000-0000000000d1`;
  const shop = { ...business, cover_path: `${BID}/profile/cover-30000000-0000-0000-0000-0000000000d2`, logo_path: `${BID}/profile/logo-30000000-0000-0000-0000-0000000000d3` };

  it("uses a small preview thumbnail and keeps the 1200 px picture for search", () => {
    const meta = buildMeta({ origin, supabaseUrl, cloudName, business: shop, item: { ...item, image_paths: [photo] } });
    expect(meta.image).toBe(`https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto:good,c_pad,b_white,w_300,h_300/${photo}`);
    expect(meta.jsonLd.image).toEqual([`https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good,c_limit,w_1200/${photo}`]);
  });

  it("uses the shop cover, then the logo, for a store page", () => {
    expect(buildMeta({ origin, supabaseUrl, cloudName, business: shop }).image).toContain(`/${shop.cover_path}`);
    expect(buildMeta({ origin, supabaseUrl, cloudName, business: { ...shop, cover_path: null } }).image).toContain(`/${shop.logo_path}`);
  });

  it("still serves older pictures from Supabase, and falls back to the icon when a Cloudinary picture has no cloud configured", () => {
    expect(buildMeta({ origin, supabaseUrl, cloudName, business }).image).toBe(`${supabaseUrl}/storage/v1/object/public/seller-media/${BID}/cover.webp`);
    expect(buildMeta({ origin, supabaseUrl, business: shop }).image).toBe(`${origin}/icon-512.png`);
  });
});

describe("noindex pages and crawler files", () => {
  it("replaces the shell's robots tag instead of adding a second one", () => {
    const shell = '<html><head><title>x</title><meta name="robots" content="index, follow" /></head></html>';
    const page = injectHead(shell, notFoundMeta({ origin }));
    expect(page.match(/<meta name="robots"/g)).toHaveLength(1);
    expect(page).toContain('content="noindex"');
  });
  it("keeps the shell's robots tag on an indexable page", () => {
    const shell = '<html><head><title>x</title><meta name="robots" content="index, follow" /></head></html>';
    const page = injectHead(shell, { title: "t", description: "d", canonical: `${origin}/b/x`, image: `${origin}/i.png`, imageAlt: "x", type: "website", jsonLd: null, noindex: false });
    expect(page).toContain('content="index, follow"');
  });
  it("blocks private and transient pages in robots.txt and lists the featured page in the sitemap", () => {
    const txt = robotsTxt(origin);
    for (const path of ["/search", "/s/", "/offline"]) expect(txt).toContain(`Disallow: ${path}`);
    expect(buildSitemap({ origin, businesses: [], items: [] })).toContain(`${origin}/featured`);
  });
});

describe("variantImagePath", () => {
  const MA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const MB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const media = [{ id: MA, kind: "image", path: "p/cover.webp" }, { id: MB, kind: "image", path: "p/blue.webp" }, { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", kind: "video", path: "p/clip.mp4" }];
  const options = {
    options: [
      { key: "color", label: "Color", values: [{ id: "grey", label: "Grey" }, { id: "blue", label: "Blue", mediaId: MB }] },
      { key: "storage", label: "Storage", values: [{ id: "128", label: "128 GB" }, { id: "256", label: "256 GB" }] }
    ],
    optionVariants: [
      { id: "v1", choice: { color: "grey", storage: "128" }, status: "available", mediaIds: [] },
      { id: "v2", choice: { color: "blue", storage: "256" }, status: "available", mediaIds: [] }
    ]
  };

  it("finds the photo of the chosen option", () => {
    expect(variantImagePath({ options, param: "blue.256", media })).toBe("p/blue.webp");
    expect(variantImagePath({ options, param: "blue.128", media })).toBe("p/blue.webp");
  });

  it("prefers the combination's own photo", () => {
    const own = { ...options, optionVariants: [{ ...options.optionVariants[0], mediaIds: [MA] }, options.optionVariants[1]] };
    expect(variantImagePath({ options: own, param: "grey.128", media })).toBe("p/cover.webp");
  });

  it("gives nothing when the choice has no photo, is partial, unknown or malformed", () => {
    expect(variantImagePath({ options, param: "grey.128", media })).toBeNull();
    expect(variantImagePath({ options, param: "blue", media })).toBeNull();
    expect(variantImagePath({ options, param: "red.128", media })).toBeNull();
    expect(variantImagePath({ options, param: "", media })).toBeNull();
    expect(variantImagePath({ options, param: "blue.256.x", media })).toBeNull();
  });

  it("gives nothing when the photo is not an image of this item, or the payload is empty", () => {
    expect(variantImagePath({ options, param: "blue.256", media: [{ id: MB, kind: "video", path: "p/x.mp4" }] })).toBeNull();
    expect(variantImagePath({ options, param: "blue.256", media: [] })).toBeNull();
    expect(variantImagePath({ options: null, param: "blue.256", media })).toBeNull();
    expect(variantImagePath({ options: { options: [], optionVariants: [] }, param: "blue.256", media })).toBeNull();
  });
});

describe("buildMeta with a variant photo", () => {
  it("uses it as the share image and keeps the plain item page as the canonical address", () => {
    const meta = buildMeta({ origin, supabaseUrl, business, item, variantPath: `${BID}/blue.webp` });
    expect(meta.image).toBe(`${supabaseUrl}/storage/v1/object/public/seller-media/${BID}/blue.webp`);
    expect(meta.canonical).toBe(`${origin}/b/fade-kings/i/${ID}`);
  });

  it("falls back to the first photo without one", () => {
    expect(buildMeta({ origin, supabaseUrl, business, item, variantPath: null }).image).toBe(buildMeta({ origin, supabaseUrl, business, item }).image);
  });
});

// The link a wishlist or Order button sends ends in ?v=<option>; WhatsApp builds its card from the page that link opens.
describe("a link that names an option (orange juice: Pure orange, Orange, Mango)", () => {
  const PURE = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const PLAIN = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const media = [{ id: PURE, kind: "image", path: "p/pure-orange.webp" }, { id: PLAIN, kind: "image", path: "p/orange.webp" }];
  const options = {
    options: [{ key: "flavour", label: "Flavour", values: [{ id: "pure-orange", label: "Pure orange", mediaId: PURE }, { id: "orange", label: "Orange", mediaId: PLAIN }, { id: "mango", label: "Mango" }] }],
    optionVariants: ["pure-orange", "orange", "mango"].map((id) => ({ id: `v-${id}`, choice: { flavour: id }, status: "available", mediaIds: [] }))
  };
  const juice = { ...item, name: "Fresh juice 1L", media };
  const cardFor = (param, over = {}) =>
    buildMeta({
      origin, supabaseUrl, business, item: { ...juice, ...over },
      variantPath: variantImagePath({ options, param, media }), variantName: variantLabel({ options, param }), variantParam: variantLabel({ options, param }) ? param : ""
    });

  it("shows the picture of the option the link names, each option its own", () => {
    expect(cardFor("pure-orange").image).toContain("p/pure-orange.webp");
    expect(cardFor("orange").image).toContain("p/orange.webp");
    expect(cardFor("pure-orange").image).not.toBe(cardFor("orange").image);
  });

  it("falls back to the item's first picture when that option has no picture of its own", () => {
    const card = cardFor("mango");
    expect(card.image).toContain(item.image_paths[0]);
    expect(card.image).not.toContain("p/pure-orange.webp");
  });

  it("falls back to the shop's cover when the item has no picture at all, and to the site icon when the shop has none either", () => {
    expect(cardFor("mango", { image_paths: [] }).image).toContain(business.cover_path);
    const bare = buildMeta({ origin, supabaseUrl, business: { ...business, cover_path: null, logo_path: null }, item: { ...juice, image_paths: [] }, variantPath: null });
    expect(bare.image).toBe(`${origin}/icon-512.png`);
  });

  it("names the option in the card title and picture text, whether or not it has its own picture", () => {
    expect(cardFor("pure-orange").title).toBe("Fresh juice 1L (Pure orange) | Fade Kings Barbershop | EpicMKT");
    expect(cardFor("mango").title).toBe("Fresh juice 1L (Mango) | Fade Kings Barbershop | EpicMKT");
    expect(cardFor("orange").imageAlt).toBe("Fresh juice 1L (Orange)");
  });

  it("gives each option its own og:url, while the canonical link stays the item's single page", () => {
    const pure = cardFor("pure-orange");
    const plain = cardFor("orange");
    expect(pure.canonical).toBe(`${origin}/b/fade-kings/i/${ID}`);
    expect(plain.canonical).toBe(pure.canonical);
    expect(pure.shareUrl).toBe(`${pure.canonical}?v=pure-orange`);
    expect(plain.shareUrl).toBe(`${pure.canonical}?v=orange`);
    const tags = headTags(pure);
    expect(tags).toContain(`<link rel="canonical" href="${pure.canonical}" />`);
    expect(tags).toContain(`<meta property="og:url" content="${pure.canonical}?v=pure-orange" />`);
  });

  it("changes nothing for a link with no option, a partial one, or one that does not exist", () => {
    const plain = buildMeta({ origin, supabaseUrl, business, item: juice });
    for (const param of ["", "no-such-flavour", "pure-orange.extra"]) {
      const card = cardFor(param);
      expect(card.title).toBe(plain.title);
      expect(card.shareUrl).toBe(plain.canonical);
      expect(card.image).toBe(plain.image);
    }
  });

  it("variantLabel says the words for a whole, existing combination and nothing else", () => {
    expect(variantLabel({ options, param: "pure-orange" })).toBe("Pure orange");
    expect(variantLabel({ options, param: "mango" })).toBe("Mango");
    expect(variantLabel({ options, param: "nope" })).toBe("");
    expect(variantLabel({ options: null, param: "mango" })).toBe("");
  });

  it("cannot be broken by an option name from a seller", () => {
    const evil = { ...options, options: [{ key: "flavour", label: "Flavour", values: [{ id: "x", label: '"><script>alert(1)</script>' }] }], optionVariants: [{ id: "v", choice: { flavour: "x" }, status: "available", mediaIds: [] }] };
    const card = buildMeta({ origin, supabaseUrl, business, item: juice, variantName: variantLabel({ options: evil, param: "x" }), variantParam: "x" });
    const html = injectHead("<html><head><title>x</title></head><body></body></html>", card);
    expect(html).not.toContain("<script>alert(1)</script>");
  });
});
