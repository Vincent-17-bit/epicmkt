import { test } from "node:test";
import assert from "node:assert/strict";
import { SYNONYM_ENTRIES, SYNONYM_CEILING, LOCAL_SYNONYMS, buildSynonymIndex, synonymFactor, synonymsOf, synonymApplies } from "./synonyms.js";
import { EMPTY_SEARCH, kindOf, searchProducts, stem } from "./index.js";

const weight = (from, to) => SYNONYM_ENTRIES.find((e) => e.from === from && e.to === to)?.weight;

test("entries are one-way, weighted 0..1, one word each, and never point at themselves", () => {
  assert.ok(SYNONYM_ENTRIES.length > 500);
  for (const e of SYNONYM_ENTRIES) {
    assert.match(e.from, /^[a-z0-9]+$/, JSON.stringify(e));
    assert.match(e.to, /^[a-z0-9]+$/, JSON.stringify(e));
    assert.notEqual(e.from, e.to);
    assert.ok(e.weight >= 0 && e.weight <= 1, JSON.stringify(e));
  }
  const seen = new Set();
  for (const e of SYNONYM_ENTRIES) {
    const key = `${e.from}>${e.to}`;
    assert.ok(!seen.has(key), `duplicate ${key}`);
    seen.add(key);
  }
});

test("direction matters: tv and television are the same thing, tv is not a screen", () => {
  assert.equal(weight("tv", "television"), 1);
  assert.equal(weight("television", "tv"), 1);
  assert.equal(weight("screen", "display"), 0.6);
  for (const [from, to] of [["tv", "screen"], ["television", "screen"], ["tv", "monitor"], ["tv", "display"], ["monitor", "screen"], ["runinga", "screen"]]) {
    assert.equal(weight(from, to), undefined, `${from} -> ${to} must not exist`);
  }
  assert.throws(() => buildSynonymIndex([{ from: "tv", to: "screen", weight: 1 }]), /not allowed/);
});

test("Swahili and sheng words map to the English noun with weight 1.0", () => {
  for (const [from, to] of [["simu", "phone"], ["jokofu", "fridge"], ["friji", "fridge"], ["runinga", "tv"], ["runinga", "television"], ["kiatu", "shoe"], ["godoro", "mattress"], ["kompyuta", "computer"], ["chaja", "charger"], ["lappy", "laptop"], ["maji", "water"], ["mkate", "bread"]]) {
    assert.equal(weight(from, to), 1, `${from} -> ${to}`);
  }
});

test("a synonym never scores as much as the exact word, even at weight 1.0", () => {
  assert.ok(SYNONYM_CEILING < 1);
  for (const w of [0, 0.3, 0.6, 1]) assert.ok(synonymFactor(w) < 1);
  assert.ok(synonymFactor(1) > synonymFactor(0.6));
});

test("the lookup holds only direct entries: a word's synonyms are never expanded a second time", () => {
  const direct = synonymsOf("screen").map((s) => s.word);
  assert.ok(direct.includes("display") && direct.includes("monitor"));
  assert.ok(!direct.includes("tv"));
  // flat view kept for the type-ahead
  assert.ok(LOCAL_SYNONYMS.simu.includes("phone"));
});

test("a synonym that names a kind applies only to products of that kind", () => {
  const index = buildSynonymIndex([{ from: "screen", to: "monitor", weight: 0.6, kinds: ["monitors"] }]);
  const [syn] = index.get("screen");
  assert.equal(synonymApplies(syn, "monitors"), true);
  assert.equal(synonymApplies(syn, "tvs"), false);
  assert.equal(synonymApplies(syn, null), false);
  assert.equal(synonymApplies({ word: "x", weight: 1, kinds: null }, null), true);
});

// ---- no chains --------------------------------------------------------------------------------------------------------------
const biz = { slug: "s", name: "Shop", town: "Nakuru" };
const prod = (id, name) => ({ id, name, regularPrice: 1000, pricing: { regularPrice: 1000, salePrice: 1000, savings: 0 }, images: [{ url: "a.png" }], videos: [], swatches: [], specs: [], highlights: [], business: biz });
const find = (products, q) => searchProducts(products, { ...EMPTY_SEARCH, q }, { itemsOnly: true }).items.map((i) => i.id);

test("no query word reaches a product through more than one synonym hop", () => {
  const byFrom = new Map();
  for (const e of SYNONYM_ENTRIES) byFrom.set(e.from, [...(byFrom.get(e.from) ?? []), e]);
  const direct = new Set(SYNONYM_ENTRIES.map((e) => `${e.from}>${e.to}`));
  let checked = 0;
  for (const first of SYNONYM_ENTRIES) {
    for (const second of byFrom.get(first.to) ?? []) {
      const a = first.from;
      const c = second.to;
      // a -> b -> c with no direct a -> c, and c a different word that a's own stem does not reach: a product called only "c" must not be found by "a"
      if (c === a || direct.has(`${a}>${c}`) || stem(a) === stem(c) || stem(first.to) === stem(c) || stem(a) === stem(first.to)) continue;
      if (c.startsWith(first.to) || first.to.startsWith(c) || c.startsWith(a) || a.startsWith(c)) continue;   // "refill" -> "refilling" is one word with an ending
      if (SYNONYM_ENTRIES.some((e) => e.from === a && stem(e.to) === stem(c))) continue;
      const candidate = prod("only-c", `${c} Standard`);
      // A product's own kind label ("Phones") is searchable text too: when it holds the word or one of its DIRECT synonyms, finding the
      // product is one legitimate hop, not a chain.
      const kind = kindOf(candidate);
      const kindWords = new Set((kind ? `${kind.label} ${kind.noun}` : "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(stem));
      if ([stem(a), ...synonymsOf(stem(a)).map((x) => x.word)].some((w) => kindWords.has(w))) continue;
      // A control product that nothing should match: if it comes back too, the query is a filler word ("online", "best") and the search
      // shows everything, which says nothing about synonyms.
      const control = prod("control", "Zqxv Plinth");
      const r = searchProducts([candidate, control], { ...EMPTY_SEARCH, q: a }, { itemsOnly: true });
      if (r.items.some((i) => i.id === "control")) continue;
      if (r.corrected) continue;   // a slip the spelling fixer mended ("refil" -> "refilling") is not a synonym
      checked++;
      assert.deepEqual(r.items.map((i) => i.id), [], `"${a}" must not find "${c}" via "${first.to}"`);
    }
  }
  assert.ok(checked >= 100, `only ${checked} chains were checked`);
});

// ---- search behaviour -------------------------------------------------------------------------------------------------------
const CATALOGUE = [
  prod("hisense", "Hisense 55 inch 4K UHD smart TV"),
  prod("lgtv", "LG 43 inch Television"),
  prod("glass1", "Tempered glass screen protector"),
  prod("glass2", "Hydrogel screen protector for Tecno"),
  prod("glass3", "Privacy screen protector for iPad"),
  prod("monitor", "Dell 24 inch LED computer monitor"),
  prod("sofa1", "3 seater fabric Sofa"),
  prod("sofa2", "L-shaped corner sofa grey"),
  prod("couchcover", "Stretch couch cover 3 seater"),
  prod("table", "Wooden coffee table")
];

test("\"tv\" finds TVs only: no screen protector, no monitor", () => {
  assert.deepEqual(find(CATALOGUE, "tv").sort(), ["hisense", "lgtv"]);
});

test("the word itself outranks its synonym: \"tv\" lists the TV before the Television, \"couch\" the couch cover before sofas of the same kind", () => {
  const ranked = find([prod("tele", "LG 43 inch Television"), prod("tv", "LG 43 inch TV")], "tv");
  assert.deepEqual(ranked, ["tv", "tele"]);
  const two = find([prod("s", "Grey sofa"), prod("c", "Grey couch")], "couch");
  assert.deepEqual(two, ["c", "s"]);
});

test("\"couch\" finds sofas", () => {
  const found = find(CATALOGUE, "couch");
  for (const id of ["sofa1", "sofa2", "couchcover"]) assert.ok(found.includes(id), id);
  assert.ok(!found.includes("table"));
});

test("\"runinga\" finds TVs and nothing about screens", () => {
  assert.deepEqual(find(CATALOGUE, "runinga").sort(), ["hisense", "lgtv"]);
});

test("\"screen\" still finds screen protectors and monitors", () => {
  const found = find(CATALOGUE, "screen");
  for (const id of ["glass1", "glass2", "glass3", "monitor"]) assert.ok(found.includes(id), id);
  assert.ok(!found.includes("table"));
  assert.ok(found.indexOf("glass1") < found.indexOf("monitor"), "the exact word ranks before the synonym");
});

// Audit of the loose legacy sets: words with two meanings that a symmetric set sent shoppers to the wrong product for.
test("audited: a word with two meanings does not find the other meaning's products", () => {
  const hit = (from, to) => weight(from, to) !== undefined;
  const never = [
    ["flat", "plot"], ["flat", "property"], ["flat", "house"], ["plot", "house"], ["plot", "apartment"], ["house", "plot"], ["apartment", "plot"],   // a flat screen is not a plot of land
    ["camera", "alarm"], ["camera", "security"], ["camera", "surveillance"],                                                                         // a camera is not an alarm
    ["furniture", "rental"], ["furniture", "kodi"], ["rental", "furniture"], ["rental", "tables"], ["rental", "chairs"],                                // furniture for sale is not a hire
    ["water", "refill"], ["glass", "window"], ["cooler", "fan"], ["cooler", "feni"], ["container", "tank"], ["disc", "brake"], ["african", "kitenge"],
    ["grill", "welder"], ["grill", "welding"], ["grill", "fabrication"], ["extension", "wig"], ["extension", "weave"], ["wig", "extension"], ["weave", "extension"],
    ["video", "photographer"], ["video", "photography"], ["video", "photoshoot"]
  ];
  for (const [from, to] of never) assert.equal(hit(from, to), false, `${from} -> ${to} must not exist`);
  // What shoppers do mean still works.
  for (const [from, to] of [["flat", "apartment"], ["apartment", "flat"], ["house", "nyumba"], ["camera", "cctv"], ["photographer", "photography"], ["window", "glass"], ["gate", "welder"], ["grill", "bbq"]]) {
    assert.ok(hit(from, to), `${from} -> ${to} should still exist`);
  }
});
