import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// A shop that prices in USD stores USD amounts, and the public site works in shillings. Any file that reads price-carrying public data
// must convert it (shopCurrency.js on the client, inKes / scalePrices on the server). This fails when a new reader is added without it,
// so a USD price can never be shown as shillings by accident.
const ROOTS = ["src/api", "api"];
const READS = /public_items|public_flash_sales|public_offers|public_item_options|public_item_tiers|public_item_custom_size|public_saved_items|public_department_browse|public_items_tier_from|products_snapshot|browse_snapshot|\bflash_sales\b/;
const CONVERTS = /shopCurrency\.js|scalePrices|inKes\(|inShillings|flashRowInKes|offerInKes|rowInKes|deepInKes|customSizeInKes|usdItemIds/;
// Reads that carry no amounts to show, or that are converted by the file that calls them.
const EXEMPT = new Set([
  "api/_lib/supabase.js", // the transport
  "api/trending.js", // search terms only; example products come from the converted snapshot
  "src/api/flash/shape.js", // shapes rows already converted by its callers (entryOf converts its own row)
  "src/api/flash/snapshot.js", // raw rows are converted by entryOf / itemRow when shaped
  "src/api/flash/early.js", // only mentions the table in a comment; rows are shaped (and converted) by entryOf
  "src/api/flash/preview.js", // the seller's own preview: shows the item as typed, in the shop's own currency
  "api/_lib/meta.js", // link previews and JSON-LD print the shop's own currency (priceCurrency), not shillings
  "api/preview.js", // same: prints amounts with the shop's currency
  "api/sitemap.js" // reads ids and dates only
]);

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return n === "node_modules" ? [] : walk(p);
  return /\.(js|jsx)$/.test(n) && !/\.test\./.test(n) && !/mock/i.test(n) ? [p] : [];
});

describe("every reader of price data converts USD shops", () => {
  for (const file of ROOTS.flatMap(walk).filter((f) => READS.test(readFileSync(f, "utf8")))) {
    const key = file.replaceAll("\\", "/");
    it(`${key}`, () => {
      if (EXEMPT.has(key)) return;
      expect(CONVERTS.test(readFileSync(file, "utf8")), `${key} reads price data but does not convert a USD shop's amounts`).toBe(true);
    });
  }
});
