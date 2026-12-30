// Link previews for /b/:slug and /b/:slug/i/:itemId (also /b/:slug?item=:id, the form flash-sale links use).
//
// The app is a client-rendered SPA, so WhatsApp, Facebook, X, Telegram and most crawlers, which do not run JavaScript, only
// ever saw the generic shell. vercel.json routes these two paths here, for crawlers only (matched by user agent); people get the static
// page straight from the CDN, with no function and no database read in front of it. The handler fetches the built index.html, puts this
// page's title, description, share image and JSON-LD into its head and returns it. Everyone gets the same page, the app
// boots as before. The head is only filled in for the crawlers' sake.
//
// If Supabase is unreachable the untouched shell is returned, so a failure here can never break a page that worked before.
// (This cannot be a Supabase edge function: on the default domain those return HTML as text/plain, which crawlers ignore.)

import { categories } from "../src/data/categories.js";
import { collageUrl, parseOrder } from "./_lib/collage.js";
import { buildMeta, injectHead, isUuid, notFoundMeta, variantImagePath, variantLabel, variantPrice } from "./_lib/meta.js";
import { cloudinaryCloud, configured, rest, rpc, siteOrigin, supabaseUrl } from "./_lib/supabase.js";

export const config = { runtime: "edge" };

const BUSINESS = "id,slug,name,category_id,tagline,description,phone,socials,country,county,town,address,lat,lng,logo_path,cover_path";
const ITEM = "id,business_id,name,description,short_description,price,price_max,price_type,availability,image_paths,media";

const html = (body, status, cache) =>
  new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache } });

export default async function handler(req) {
  const url = new URL(req.url);
  const origin = siteOrigin(req);
  const slug = (url.searchParams.get("slug") ?? "").trim();
  const itemId = (url.searchParams.get("item") ?? "").trim();
  const variant = (url.searchParams.get("v") ?? "").trim().slice(0, 200);

  // /index.html is a real file, and Vercel serves files before rewrites, so this is the built shell and not this function.
  const shellRes = await fetch(new URL("/index.html", url.origin)).catch(() => null);
  if (!shellRes?.ok) return new Response("Temporarily unavailable", { status: 502, headers: { "Cache-Control": "no-store" } });
  const shell = await shellRes.text();

  if (!configured() || !slug) return html(shell, 200, "public, s-maxage=60");

  try {
    const [business] = await rest(`public_businesses?select=${BUSINESS}&slug=eq.${encodeURIComponent(slug)}&limit=1`);
    if (!business) return html(injectHead(shell, notFoundMeta({ origin })), 404, "public, s-maxage=60");

    let item = null;
    if (isUuid(itemId)) {
      [item] = await rest(`public_items?select=${ITEM}&id=eq.${itemId}&business_id=eq.${business.id}&limit=1`);
      // A removed or unknown item still gets the store's own preview, as the app itself shows the store in that case.
    }
    // The admin's name for the category (it can be renamed or added in the admin site); the built-in name if that lookup fails.
    // The shop's currency is read on its own so a database without migration 0211 still serves the page (as KES).
    const [{ currency } = {}] = await rest(`public_businesses?select=currency&id=eq.${business.id}&limit=1`).catch(() => []);
    if (currency === "USD") business.currency = "USD";
    const [cat] = await rest(`categories?select=name&id=eq.${encodeURIComponent(business.category_id ?? "")}&limit=1`).catch(() => []);
    const categoryName = cat?.name ?? categories.find((c) => c.id === business.category_id)?.name ?? "";
    const options = item && variant ? await rpc("public_item_options", { p_item: item.id }, { timeoutMs: 2500 }).catch(() => null) : null;
    const variantPath = options ? variantImagePath({ options, param: variant, media: item.media }) : null;
    const variantName = options ? variantLabel({ options, param: variant }) : "";
    const own = options ? variantPrice({ options, param: variant }) : null;
    if (own !== null) item = { ...item, price: own, price_type: "fixed" };
    let meta = buildMeta({ origin, supabaseUrl: supabaseUrl(), cloudName: cloudinaryCloud(), business, item, categoryName, variantPath, variantName, variantParam: variantName ? variant : "" });
    // A whole order's link: one picture of every item's chosen photo.
    const order = item ? [] : parseOrder(url.searchParams.get("o")).filter((x) => isUuid(x.id));
    if (order.length > 1) {
      const rows = await rest(`public_items?select=id,image_paths,media&id=in.(${order.map((x) => x.id).join(",")})&business_id=eq.${business.id}`).catch(() => []);
      const paths = await Promise.all(
        order.map(async ({ id, variant: v }) => {
          const row = rows.find((r) => r.id === id);
          if (!row) return null;
          const opts = v ? await rpc("public_item_options", { p_item: id }, { timeoutMs: 2500 }).catch(() => null) : null;
          return (opts && variantImagePath({ options: opts, param: v, media: row.media })) || row.image_paths?.[0] || null;
        })
      );
      const image = collageUrl(cloudinaryCloud(), paths);
      if (image) meta = { ...meta, image, imageAlt: `${order.length} items`, cardTitle: `${order.length} items`, cardText: business.name, compact: false, shareUrl: `${meta.canonical}?o=${encodeURIComponent(url.searchParams.get("o"))}` };
    }
    const page = injectHead(shell, meta);
    return html(page, 200, "public, s-maxage=300, stale-while-revalidate=86400");
  } catch {
    return html(shell, 200, "no-store");
  }
}
