// Prints the top results of the reproduction queries against a fixed catalogue. Used for before/after tables:
//   node scripts/search-repro.mjs
import { EMPTY_SEARCH, searchProducts } from "../shared/src/search/index.js";

const biz = { slug: "shop", name: "Shop", town: "Nakuru", isOpen: true };
const p = (id, name, over = {}) => ({ id, name, regularPrice: 1000, pricing: { regularPrice: 1000, salePrice: 1000, savings: 0 }, images: [{ url: "a.png" }], videos: [], swatches: [], specs: [], highlights: [], business: biz, ...over });

export const REPRO_CATALOGUE = [
  p("iph13", "Apple iPhone 13 128GB", { brand: "Apple", regularPrice: 75000, pricing: { regularPrice: 75000, salePrice: 75000, savings: 0 } }),
  p("iph14", "Apple iPhone 14 Pro 256GB", { brand: "Apple", regularPrice: 120000, pricing: { regularPrice: 120000, salePrice: 120000, savings: 0 } }),
  p("galaxy", "Samsung Galaxy A15 128GB", { brand: "Samsung", regularPrice: 22000, pricing: { regularPrice: 22000, salePrice: 22000, savings: 0 } }),
  ...Array.from({ length: 8 }, (_, i) => p(`case${i}`, `iPhone 13 silicone case ${["black", "blue", "red", "green", "pink", "clear", "white", "grey"][i]}`, { regularPrice: 500, pricing: { regularPrice: 500, salePrice: 500, savings: 0 } })),
  p("tv", "Hisense 55 inch 4K UHD smart TV", { brand: "Hisense", regularPrice: 58500, pricing: { regularPrice: 58500, salePrice: 58500, savings: 0 } }),
  p("tv2", "Samsung 43 inch Frameless Smart TV", { brand: "Samsung", regularPrice: 32000, pricing: { regularPrice: 32000, salePrice: 32000, savings: 0 } }),
  p("glass", "Tempered glass screen protector", { regularPrice: 300, pricing: { regularPrice: 300, salePrice: 300, savings: 0 } }),
  p("glass2", "Tempered glass screen protector for Samsung", { regularPrice: 300, pricing: { regularPrice: 300, salePrice: 300, savings: 0 } }),
  p("glass3", "Hydrogel screen protector for Tecno", { regularPrice: 250, pricing: { regularPrice: 250, salePrice: 250, savings: 0 } }),
  p("glass4", "Privacy screen protector for iPad", { regularPrice: 400, pricing: { regularPrice: 400, salePrice: 400, savings: 0 } }),
  p("monitor", "Dell 24 inch LED computer monitor", { brand: "Dell", regularPrice: 14000, pricing: { regularPrice: 14000, salePrice: 14000, savings: 0 } }),
  p("sofa", "3 seater fabric Sofa", { regularPrice: 38000, pricing: { regularPrice: 38000, salePrice: 38000, savings: 0 } }),
  p("sofa2", "L-shaped corner sofa grey", { regularPrice: 65000, pricing: { regularPrice: 65000, salePrice: 65000, savings: 0 } }),
  p("charger", "Samsung 25W fast charger", { brand: "Samsung", regularPrice: 1800, pricing: { regularPrice: 1800, salePrice: 1800, savings: 0 } })
];

export const REPRO_QUERIES = ["iphone", "iphone case", "tv", "couch", "runinga", "screen", "samsung", "cheap samsung phone under 25k", "ipone 13 case"];

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const q of REPRO_QUERIES) {
    const r = searchProducts(REPRO_CATALOGUE, { ...EMPTY_SEARCH, q }, { pageSize: 5, itemsOnly: true });
    console.log(`${q.padEnd(32)} total=${String(r.total).padEnd(3)} ${r.items.map((i) => i.id).join(", ")}`);
  }
}
