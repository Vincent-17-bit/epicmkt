import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildCatalogue } from "../../scripts/recommendation-audit.mjs";
import { ALL_TYPES } from "../../scripts/seeds/index.mjs";

const TOWNS = [["nairobi", "Nairobi"], ["kisumu", "Kisumu"], ["nakuru", "Nakuru"], ["mombasa", "Mombasa"], ["eldoret", "Eldoret"], ["thika", "Thika"]];
const shops = TOWNS.flatMap(([slug, town]) => [1, 2].map((n) => ({ slug: `${slug}-${n}`, name: `${town} Shop ${n}`, town, county: town, categoryId: null })));
const byType = new Map(ALL_TYPES.map((t) => [t.id, t]));

const EXTRA = [
  ["phone", "iPhone 13 128GB", "Apple", 72000, "nairobi-1"], ["phone", "iPhone 13 Pro 256GB", "Apple", 98000, "nairobi-2"], ["phone", "iPhone 12 64GB", "Apple", 52000, "kisumu-1"],
  ["phone", "iPhone 11 64GB", "Apple", 38000, "mombasa-1"], ["phone", "iPhone 14 128GB", "Apple", 89000, "nakuru-1"],
  ["phone", "Samsung Galaxy A15 128GB", "Samsung", 21500, "nairobi-1"], ["phone", "Samsung Galaxy A54 5G", "Samsung", 48000, "kisumu-2"], ["phone", "Samsung Galaxy S23", "Samsung", 105000, "nairobi-2"],
  ["phone", "Samsung Galaxy A05 64GB", "Samsung", 14500, "eldoret-1"], ["phone", "Samsung Galaxy A24", "Samsung", 29500, "thika-1"],
  ["phone", "Tecno Spark 20 128GB", "Tecno", 15500, "nairobi-1"], ["phone", "Tecno Spark 20 Pro", "Tecno", 19800, "mombasa-2"], ["phone", "Tecno Camon 20", "Tecno", 24500, "nakuru-2"], ["phone", "Tecno Spark 10", "Tecno", 12500, "kisumu-1"],
  ["phone", "Infinix Hot 30 128GB", "Infinix", 14900, "eldoret-2"], ["phone", "Infinix Note 30", "Infinix", 21000, "thika-2"], ["phone", "Itel A60 32GB", "Itel", 7500, "kisumu-2"], ["phone", "Redmi 12 128GB", "Xiaomi", 17500, "nairobi-1"], ["phone", "Oppo A18", "Oppo", 13500, "mombasa-1"],
  ["laptop", "HP 15 Core i5 laptop 8GB 256GB", "HP", 58000, "nairobi-1"], ["laptop", "Dell Latitude 5420 laptop", "Dell", 52000, "nairobi-2"], ["laptop", "Lenovo ThinkPad T480 laptop", "Lenovo", 36000, "kisumu-1"],
  ["laptop", "Apple MacBook Air M1 laptop", "Apple", 115000, "nairobi-2"], ["laptop", "Acer Aspire 5 laptop", "Acer", 54000, "nakuru-1"], ["laptop", "HP EliteBook 840 laptop refurbished", "HP", 41000, "mombasa-1"],
  ["phone-charger", "Samsung 25W fast charger", "Samsung", 1800, "nairobi-1"], ["phone-charger", "iPhone 20W USB-C charger", "Apple", 2200, "kisumu-1"], ["phone-charger", "Oraimo 18W phone charger", "Oraimo", 900, "nakuru-1"], ["phone-charger", "Tecno fast charger 18W", "Tecno", 1000, "thika-1"],
  ["laptop-charger", "HP laptop charger 65W", "HP", 2800, "nairobi-1"], ["laptop-charger", "Dell laptop charger 65W", "Dell", 3000, "nairobi-2"], ["laptop-charger", "Lenovo laptop charger", "Lenovo", 2900, "mombasa-1"],
  ["phone-case", "iPhone 13 case", "", 600, "nairobi-1"], ["phone-case", "Samsung A15 case", "", 450, "kisumu-1"], ["phone-case", "Tecno Spark 20 case", "", 350, "nakuru-1"],
  ["screen-protector", "iPhone 13 screen protector", "", 500, "nairobi-1"], ["screen-protector", "Samsung A54 screen protector", "", 450, "kisumu-2"], ["screen-protector", "Tecno Spark 20 screen guard", "", 300, "mombasa-1"],
  ["phone-repair", "iPhone 13 screen replacement", "", 9500, "nairobi-1"], ["phone-repair", "Samsung phone screen repair", "", 4500, "kisumu-1"], ["phone-repair", "Phone battery replacement", "", 1800, "nakuru-1"],
  ["tv", "Hisense 55 inch 4K smart TV", "Hisense", 58500, "nairobi-1"], ["tv", "Samsung 43 inch smart TV", "Samsung", 41000, "kisumu-1"], ["tv", "TCL 32 inch TV", "TCL", 16500, "mombasa-1"], ["tv", "LG 50 inch 4K TV", "LG", 54000, "nairobi-2"], ["tv", "Vitron 24 inch LED TV", "Vitron", 9800, "eldoret-1"],
  ["fridge-freezer", "Hisense 200L fridge", "Hisense", 28500, "nairobi-1"], ["fridge-freezer", "Samsung double door fridge 350L", "Samsung", 78000, "nairobi-2"], ["fridge-freezer", "Ramtons chest freezer 300L", "Ramtons", 38000, "kisumu-1"], ["fridge-freezer", "LG fridge 260L", "LG", 52000, "mombasa-1"],
  ["washing-machine", "LG 8kg front load washing machine", "LG", 62000, "nairobi-1"], ["washing-machine", "Hisense 7kg top load washing machine", "Hisense", 34000, "nakuru-1"],
  ["shoes", "Nike Air Force 1 sneakers", "Nike", 9500, "nairobi-1"], ["shoes", "Adidas Samba sneakers", "Adidas", 8500, "nairobi-2"], ["shoes", "Bata school shoes black", "Bata", 1800, "kisumu-1"], ["shoes", "Men leather office shoes", "", 3500, "nakuru-1"], ["shoes", "Ladies heels", "", 2200, "mombasa-1"], ["shoes", "Maasai sandals", "", 900, "nairobi-1"],
  ["clothing", "Mtumba jeans", "", 600, "nairobi-1"], ["clothing", "Mtumba dress", "", 500, "kisumu-1"], ["clothing", "Mtumba jacket", "", 900, "nakuru-1"], ["clothing", "Ladies floral dress", "", 2500, "mombasa-1"], ["clothing", "Men polo shirt", "", 1200, "thika-1"],
  ["flour-cereals-rice", "Jogoo maize flour 2kg", "Jogoo", 190, "nairobi-1"], ["flour-cereals-rice", "Pembe maize flour 2kg", "Pembe", 185, "kisumu-1"], ["flour-cereals-rice", "Exe wheat flour 2kg", "Exe", 200, "nakuru-1"], ["flour-cereals-rice", "Pishori rice 2kg", "", 420, "mombasa-1"],
  ["tea-coffee-sugar", "Mumias sugar 2kg", "Mumias", 310, "nairobi-1"], ["tea-coffee-sugar", "Ketepa tea bags 100", "Ketepa", 260, "eldoret-1"],
  ["sofa", "3 seater fabric sofa", "", 38000, "nairobi-1"], ["sofa", "L-shaped sofa grey", "", 85000, "nairobi-2"], ["sofa", "Sofa set 5 seater", "", 65000, "kisumu-1"],
  ["plumbing-service", "Plumber pipe repair and leak detection", "", 1500, "kisumu-1"], ["plumbing-service", "Plumbing and drainage services", "", 2000, "nairobi-1"], ["plumbing-service", "Water heater installation", "", 3500, "nakuru-1"], ["plumbing-service", "Plumber toilet and sink fitting", "", 1800, "kisumu-2"],
  ["electrical-service", "Electrician house wiring", "", 4000, "nairobi-2"], ["electrical-service", "Electrician fault finding", "", 1500, "kisumu-1"],
  ["salon-service", "Ladies haircut and blow dry", "", 800, "nairobi-1"], ["barbershop-service", "Men haircut", "", 300, "kisumu-1"], ["braiding-service", "Knotless braids", "", 3500, "nairobi-2"],
  ["garage-service", "Car service and oil change", "", 5500, "nairobi-1"], ["car-wash", "Car wash saloon", "", 500, "nakuru-1"],
  ["earphones-headphones", "Oraimo FreePods wireless earbuds", "Oraimo", 2500, "nairobi-1"], ["earphones-headphones", "JBL Tune 510BT headphones", "JBL", 6500, "kisumu-1"], ["earphones-headphones", "Apple AirPods Pro", "Apple", 28000, "nairobi-2"],
  ["speaker-soundbar", "JBL Flip 6 Bluetooth speaker", "JBL", 15000, "nairobi-1"], ["speaker-soundbar", "Sony soundbar 2.1", "Sony", 22000, "nairobi-2"],
  ["power-bank", "Oraimo 20000mAh power bank", "Oraimo", 2800, "nairobi-1"], ["power-bank", "Anker 10000mAh power bank", "Anker", 3500, "kisumu-1"],
  ["router-extender", "TP-Link Wi-Fi router", "TP-Link", 3200, "nairobi-1"], ["printer", "HP LaserJet printer", "HP", 24000, "nairobi-2"], ["ink-toner", "HP 85A toner cartridge", "HP", 6500, "nairobi-1"],
  ["tyre", "Bridgestone tyre 205/65R15", "Bridgestone", 9500, "nairobi-1"], ["car-battery", "Chloride Exide car battery 65Ah", "Exide", 12500, "nairobi-2"], ["engine-oil", "Mobil 5W-30 engine oil 4L", "Mobil", 4800, "nakuru-1"],
  ["solar-panel", "Jinko 200W solar panel", "Jinko", 14500, "nairobi-1"], ["cctv-camera-kit", "Hikvision 4 camera CCTV kit", "Hikvision", 28000, "nairobi-2"],
  ["mattress", "Quilted mattress 5x6", "", 14500, "nairobi-1"], ["bed", "Wooden bed 5x6", "", 18500, "kisumu-1"], ["table", "Dining table 6 seater", "", 22000, "nakuru-1"], ["chair", "Office chair", "", 7500, "nairobi-2"],
  ["cooker-microwave", "Ramtons microwave 20L", "Ramtons", 8500, "nairobi-1"], ["cooker-microwave", "Gas cooker 4 burner", "", 24000, "kisumu-1"], ["fan-heater-small-appliance", "Standing fan 16 inch", "", 3200, "nairobi-1"], ["fan-heater-small-appliance", "Electric kettle 1.7L", "Ramtons", 1800, "nakuru-1"],
  ["lpg-gas", "LPG gas refill 6kg", "", 1100, "nairobi-1"], ["lpg-gas", "LPG gas refill 13kg", "", 2500, "kisumu-1"], ["drinking-water", "Bottled drinking water 500ml", "", 40, "nairobi-1"]
];

export function buildFixture() {
  const mk = (id, name, typeId, price, shopSlug, brand = "") => {
    const t = byType.get(typeId);
    const shop = shops.find((s) => s.slug === shopSlug);
    return {
      id, slug: id, name, brand: brand || undefined, productTypeId: typeId, kind: t.kind === "service" ? "service" : "product",
      regularPrice: price, pricing: { regularPrice: price, salePrice: price, savings: 0 }, images: [{ url: "a.png" }], videos: [], swatches: [], specs: [], highlights: [],
      business: { slug: shop.slug, name: shop.name, town: shop.town, county: shop.county, categoryId: shop.categoryId, isOpen: true, verified: false, featured: false, delivery: null }
    };
  };
  const seeded = buildCatalogue().map((item, i) => mk(item.id, item.name, item.typeId, 500 + (i % 17) * 350, shops[i % shops.length].slug));
  const extra = EXTRA.map(([typeId, name, brand, price, shop], i) => mk(`x${i + 1}`, name, typeId, price, shop, brand));
  return [...seeded, ...extra];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const items = buildFixture();
  writeFileSync(new URL("./fixture.json", import.meta.url), `${JSON.stringify(items)}\n`);
  console.log(`${items.length} items`);
}
