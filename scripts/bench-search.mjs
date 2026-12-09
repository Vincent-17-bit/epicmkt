// Benchmarks searchProducts() on a generated catalogue: node scripts/bench-search.mjs [products=10000] [rounds=5]
// Reports the one-off index build (describe + lexicon) and, per query, the median and p95 of the warm run time.
// Data and queries are deterministic so before/after runs are comparable.
import { performance } from "node:perf_hooks";
import { EMPTY_SEARCH, searchProducts } from "../shared/src/search/index.js";

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const BRANDS = ["Samsung", "Apple", "Tecno", "Infinix", "Hisense", "LG", "Sony", "JBL", "Oraimo", "Dell", "HP", "Lenovo", "Nokia", "Xiaomi"];
const THINGS = [
  "smartphone 128GB", "iPhone 13 silicone case", "tempered glass screen protector", "55 inch 4K smart TV", "fast charger 25W", "USB-C cable", "bluetooth speaker", "wireless earbuds",
  "laptop 15.6 inch", "computer monitor 24 inch", "3 seater sofa", "double bed mattress", "dining table 6 seater", "fridge 200L", "microwave 20L", "blender 1.5L", "electric kettle",
  "men's sneakers", "ladies handbag", "cotton t-shirt", "denim jeans", "school uniform", "wristwatch", "perfume 100ml", "bedsheet set", "curtains pair", "office chair", "gas cooker 4 burner",
  "water tank 1000L", "solar panel 200W", "car tyre 195/65R15", "motorbike helmet", "maize flour 2kg", "cooking oil 3L", "white bread 400g", "mandazi pack"
];
const TOWNS = ["Nakuru", "Nairobi", "Kisumu", "Mombasa", "Eldoret", "Vihiga"];
export function generate(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const price = 100 + Math.floor(rnd() * 90000);
    const name = `${pick(BRANDS)} ${pick(THINGS)}${rnd() < 0.3 ? ` ${["black", "blue", "silver", "red"][i % 4]}` : ""}`;
    out.push({
      id: `p${i}`, name, brand: name.split(" ")[0], regularPrice: price, pricing: { regularPrice: price, salePrice: price, savings: 0 },
      images: [{ url: "a.png" }], videos: [], swatches: [], specs: [], highlights: [], createdAt: new Date(1.7e12 + i * 1e6).toISOString(),
      business: { slug: `s${i % 40}`, name: `Shop ${i % 40}`, town: TOWNS[i % TOWNS.length], isOpen: true }
    });
  }
  return out;
}
export const QUERIES = [
  "iphone", "iphone case", "iphone 13 case", "tv", "television", "runinga", "couch", "sofa", "screen", "samsung", "samsung phone", "cheap samsung phone under 25k", "ipone 13 case",
  "charger", "cable", "speaker", "bluetooth speaker", "earbuds", "laptop", "monitor", "mattress", "table", "fridge", "microwave", "blender", "kettle", "sneakers", "handbag", "jeans",
  "uniform", "watch", "perfume", "bedsheet", "curtains", "office chair", "cooker", "water tank", "solar panel", "tyre", "helmet", "flour", "cooking oil", "bread", "mandazi",
  "tecno phone", "hisense tv 55 inch", "lg fridge", "dell laptop", "black sneakers nakuru", "jbl speaker under 5000"
];
const quantile = (xs, q) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))];

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = Number(process.argv[2] ?? 10000);
  const rounds = Number(process.argv[3] ?? 5);
  const products = generate(n);
  let t = performance.now();
  searchProducts(products, { ...EMPTY_SEARCH, q: "warmup" }, { itemsOnly: true });
  const build = performance.now() - t;
  const times = [];
  for (let r = 0; r < rounds; r++) {
    for (const q of QUERIES) {
      t = performance.now();
      searchProducts(products, { ...EMPTY_SEARCH, q });
      times.push(performance.now() - t);
    }
  }
  console.log(JSON.stringify({ products: n, queries: QUERIES.length, rounds, buildMs: +build.toFixed(1), medianMs: +quantile(times, 0.5).toFixed(2), p95Ms: +quantile(times, 0.95).toFixed(2) }));
}
