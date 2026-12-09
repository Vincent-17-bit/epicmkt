// What a shopper may mean by a word, as ONE-WAY, WEIGHTED entries: { from, to, weight, kinds? }.
//
//   from    the word typed. One word, lower case, a-z and 0-9.
//   to      a word a product may use instead.
//   weight  0..1. How sure we are that a listing with `to` is what someone who typed `from` wants. A synonym match scores
//           weight x (what the exact word would have scored), and never as much as it: see SYNONYM_CEILING.
//   kinds   optional kind ids: the entry applies only to a product of one of those kinds ("screen" finds a *monitor*, not a
//           cable that mentions a monitor).
//
// Direction matters. "tv" finds "television" (1.0) and "television" finds "tv" (1.0), but "tv" does NOT find "screen": a screen
// protector is not a television. "screen" may find "display" (0.6). Entries are read ONE hop only: a query word is looked up once,
// and the words it finds are never looked up again, so a chain (tv -> screen -> monitor) cannot form. synonyms.test.js proves it
// over the whole table.
//
// Where the entries come from, highest priority first (the first source to name a from -> to pair wins):
//   1. CORE: written out by hand, with the weights a person chose, for the words that are searched most.
//   2. SWAHILI: Swahili and sheng words, mapped to the English noun at 1.0.
//   3. DIRECTIONAL: the older one-way word lists of localWords.js, at 0.8.
//   4. LEGACY_SETS: the older loose sets of localWords.js, every pair in both directions at 0.7 (these were NOT audited one by
//      one; they keep the recall they always had, but score below the hand-written entries and below exact words).
import { DIRECTIONAL, LEGACY_SETS } from "./localWords.js";

/** A synonym match is worth at most this share of the exact word, so an exact word always ranks first, even at weight 1.0. */
export const SYNONYM_CEILING = 0.95;
/** The share of the exact-match score a synonym of this weight earns. */
export const synonymFactor = (weight) => Math.max(0, Math.min(1, weight)) * SYNONYM_CEILING;
/** A synonym this weak or weaker never makes a product a "strong" match on its own (see search.js). */
export const STRONG_MIN_WEIGHT = 0.5;

/** Pairs that must never exist: each names two different things a loose list once mixed up. */
export const FORBIDDEN = [
  ["tv", "screen"], ["television", "screen"], ["runinga", "screen"], ["tv", "monitor"], ["television", "monitor"], ["tv", "display"], ["tv", "lcd"],
  ["monitor", "screen"], ["phone", "case"], ["phone", "charger"], ["phone", "screen"], ["laptop", "screen"]
];
// Audit of the loose LEGACY_SETS: a word with two meanings sent shoppers to the other meaning's products. Each line names the
// word (or group) and what it must not find. "flat" is an apartment, never a plot of land; "cooler" is an ice box, not a fan.
const HOMES = ["house", "apartment", "flat", "bedsitter", "bedsit", "studio", "maisonette", "bungalow", "nyumba"];
const apart = (as, bs) => as.flatMap((a) => bs.flatMap((b) => [[a, b], [b, a]]));
const AUDITED_OUT = [
  ...apart(["plot"], HOMES), ...apart(["property"], ["flat", "bedsit", "bedsitter", "studio"]), ["flat", "house"], ["flat", "nyumba"], ["flat", "maisonette"], ["flat", "bungalow"],
  ...["alarm", "security", "surveillance"].map((w) => ["camera", w]),
  ...apart(["furniture", "chairs", "tables"], ["rental", "kodi"]),
  ["water", "refill"], ["glass", "window"], ["glass", "dirisha"], ["container", "tank"], ["container", "tanki"], ["container", "jerrycan"],
  ["disc", "brake"], ["disc", "breki"], ["african", "kitenge"], ["african", "ankara"],
  ...["feni", "fan", "ventilator"].map((w) => ["cooler", w]),
  ...["welder", "welding", "fabrication", "fabricator"].map((w) => ["grill", w]),
  ...apart(["extension"], ["wig", "weave", "hairpiece", "closure", "frontal"]),
  ...["photographer", "photography", "photoshoot", "photos", "photo"].map((w) => ["video", w])
];
const forbidden = new Set([...FORBIDDEN, ...AUDITED_OUT].map(([a, b]) => `${a}>${b}`));

// ---- how the entries are written ------------------------------------------------------------------------------------------------
const E = (from, to, weight, kinds) => ({ from, to, weight, ...(kinds ? { kinds } : {}) });
const oneWay = (from, tos, weight, kinds) => tos.map((to) => E(from, to, weight, kinds));
const both = (a, b, weight, kinds) => [E(a, b, weight, kinds), E(b, a, weight, kinds)];
// The same thing under several names: every word finds every other at `weight`.
const same = (words, weight = 1) => words.flatMap((a) => words.filter((b) => b !== a).map((b) => E(a, b, weight)));

const CORE = [
  // Screens and TVs. "tv" is a television; a screen is a looser thing (a monitor, a display, a protector's "screen").
  ...same(["tv", "television", "runinga"]),
  ...oneWay("screen", ["display", "lcd"], 0.6), ...oneWay("display", ["screen"], 0.6), ...oneWay("lcd", ["screen", "display"], 0.6), ...oneWay("display", ["lcd"], 0.5),
  ...oneWay("screen", ["monitor"], 0.6, ["monitors"]), ...oneWay("monitor", ["display"], 0.6),
  // Phones and what goes with them.
  ...same(["phone", "smartphone", "simu", "cellphone", "handset"]), ...both("phone", "mobile", 0.9),
  ...both("charger", "chaja", 1), ...both("charger", "adapter", 0.6), ...both("charger", "adaptor", 0.6), ...both("adapter", "adaptor", 1), ...both("cable", "waya", 1),
  ...same(["earphone", "earbud"]), ...both("earphone", "headphone", 0.8), ...both("earphone", "handsfree", 0.9), ...both("earphone", "earpiece", 0.9), ...both("earphone", "headset", 0.7),
  ...oneWay("ipad", ["tablet"], 0.8), ...oneWay("tablet", ["ipad"], 0.5),
  // Computers.
  ...same(["computer", "pc", "kompyuta"]), ...both("computer", "desktop", 0.7),
  ...same(["laptop", "lappy"]), ...oneWay("laptop", ["notebook"], 0.8), ...oneWay("notebook", ["laptop"], 0.5), ...oneWay("macbook", ["laptop"], 0.8), ...oneWay("chromebook", ["laptop"], 0.8),
  ...oneWay("laptop", ["macbook", "chromebook"], 0.5),
  // Home.
  ...same(["sofa", "couch", "settee", "kochi"]), ...oneWay("sofa", ["seater"], 0.5), ...oneWay("couch", ["seater"], 0.5),
  ...same(["fridge", "refrigerator", "jokofu", "friji"]), ...both("fridge", "freezer", 0.6),
  ...same(["wardrobe", "closet", "kabati"]), ...both("wardrobe", "cupboard", 0.8),
  ...same(["bed", "kitanda"]), ...both("bed", "bunk", 0.7),
  // Words the old one-way list had, now with a weight.
  ...oneWay("perfume", ["fragrance", "cologne"], 0.9), ...oneWay("perfume", ["parfum"], 1), ...oneWay("speaker", ["soundbar"], 0.8), ...oneWay("speaker", ["sound"], 0.4), ...oneWay("soundbar", ["speaker"], 0.8),
  ...oneWay("shoe", ["sneaker", "sandal"], 0.8), ...oneWay("trouser", ["pant"], 1), ...oneWay("trouser", ["jean"], 0.7), ...oneWay("jean", ["denim"], 0.9), ...oneWay("jean", ["trouser"], 0.6),
  ...both("cooker", "jiko", 1), ...both("tyre", "tire", 1), ...oneWay("usb", ["flash"], 0.8), ...oneWay("flash", ["usb"], 0.5), ...both("carpet", "rug", 1), ...oneWay("massage", ["spa"], 0.8),
  ...oneWay("cyber", ["printing", "photocopy"], 0.8), ...oneWay("chocolate", ["sweet"], 0.6), ...both("wood", "timber", 1), ...oneWay("bulb", ["light"], 0.6)
];

// Swahili and sheng words. The first English word each maps to is the noun it means (1.0); the rest are near-equivalents (0.8).
// A word whose meaning is a whole group of trades (fundi) or that is not the noun of its first target (kioo) says so explicitly.
const SWAHILI = new Set([
  "simu", "kiatu", "viatu", "nguo", "unga", "sukari", "mchele", "mafuta", "mkate", "maziwa", "chai", "nyama", "samaki", "kuku", "mayai", "viazi", "nyanya", "vitunguu", "sukuma", "maharagwe",
  "mboga", "matunda", "maji", "begi", "mkoba", "saa", "kiti", "meza", "kitanda", "godoro", "kinyozi", "nywele", "kusuka", "msuko", "gari", "pikipiki", "boda", "baiskeli", "friji", "jokofu",
  "runinga", "redio", "kompyuta", "lappy", "compy", "mabati", "cherehani", "jiko", "mtungi", "machungwa", "tangawizi", "ndengu", "kamande", "omena", "kienyeji", "dawa", "homa", "miwani",
  "chaja", "earfones", "kuosha", "mekanika", "simiti", "stima", "mbao", "mbwa", "mbegu", "mahindi", "kunyoa", "nduthi", "matatu", "maandazi", "mandazi", "ugali", "pilau"
]);
const SWAHILI_OVERRIDES = {
  fundi: 0.8,                                   // a handyman: tailor, mechanic, plumber ... none of them more than the others
  kioo: { glass: 1, mirror: 1, screen: 0.6 }     // glass or a mirror first; a screen only loosely
};

// The loose sets that CORE replaces with one-way entries. They are skipped, not merely filtered: a set that mixed "tv" with "screen"
// would still let "screen" find TVs through its other pairs.
const REPLACED_SETS = new Set([
  ["screen", "display", "lcd"], ["monitor", "screen"], ["tv", "television", "runinga", "screen"], ["phone", "simu", "mobile", "cellphone", "smartphone", "handset"],
  ["charger", "adapter", "adaptor", "chaja"], ["cable", "waya"], ["earphone", "earbud", "headphone", "headset", "handsfree", "earpiece"], ["tablet", "ipad"],
  ["computer", "pc", "desktop", "kompyuta"], ["laptop", "notebook", "lappy", "macbook", "chromebook"], ["sofa", "couch", "settee", "seater", "kochi"],
  ["wardrobe", "closet", "cupboard", "kabati"], ["bed", "kitanda", "bunk"], ["fridge", "refrigerator", "freezer", "jokofu", "friji"]
].map((set) => [...set].sort().join(" ")));

// ---- building the index ---------------------------------------------------------------------------------------------------------
export const stemWord = (word) => {
  if (word.length <= 3) return word;
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  if (/(sses|shes|ches|xes)$/.test(word)) return word.slice(0, -2);
  if (/[^s]s$/.test(word)) return word.slice(0, -1);
  return word;
};
const WORD = /^[a-z0-9]+$/;

function buildEntries() {
  const out = new Map();
  const add = (e) => {
    if (!WORD.test(e.from) || !WORD.test(e.to) || e.from === e.to) return;
    const key = `${e.from}>${e.to}`;
    if (forbidden.has(key)) return;          // a loose source mixing up two things
    if (!out.has(key)) out.set(key, e);       // first source wins
  };
  for (const e of CORE) {
    if (forbidden.has(`${e.from}>${e.to}`)) throw new Error(`synonym ${e.from} -> ${e.to} is not allowed`);
    if (!out.has(`${e.from}>${e.to}`)) out.set(`${e.from}>${e.to}`, e);
  }
  for (const [from, tos] of Object.entries(DIRECTIONAL)) {
    const key = from.toLowerCase();
    const override = SWAHILI_OVERRIDES[key];
    if (override && typeof override === "object") {
      for (const [to, weight] of Object.entries(override)) add(E(key, to, weight));
    } else if (typeof override === "number") {
      for (const to of tos) add(E(key, to.toLowerCase(), override));
    } else if (SWAHILI.has(key)) {
      tos.forEach((to, i) => add(E(key, to.toLowerCase(), i === 0 ? 1 : 0.8)));
    }
  }
  for (const [from, tos] of Object.entries(DIRECTIONAL)) {
    const key = from.toLowerCase();
    if (SWAHILI.has(key) || SWAHILI_OVERRIDES[key] !== undefined) continue;
    for (const to of tos) add(E(key, to.toLowerCase(), 0.8));
  }
  for (const set of LEGACY_SETS) {
    if (REPLACED_SETS.has([...set].sort().join(" "))) continue;
    const words = set.map((w) => w.toLowerCase()).filter((w) => WORD.test(w));
    for (const a of words) for (const b of words) if (a !== b) add(E(a, b, 0.7));
  }
  return [...out.values()];
}

/**
 * Builds the lookup from entries: stemmed `from` -> [{ word (stemmed), weight, kinds }]. Checks every entry; throws on a bad weight,
 * a word that is not one plain word, or a pair in FORBIDDEN. Pure.
 */
export function buildSynonymIndex(entries) {
  const index = new Map();
  for (const e of entries) {
    if (!WORD.test(e.from) || !WORD.test(e.to)) throw new Error(`synonym ${e.from} -> ${e.to}: one plain word each`);
    if (!(e.weight >= 0 && e.weight <= 1)) throw new Error(`synonym ${e.from} -> ${e.to}: weight must be 0..1`);
    if (forbidden.has(`${e.from}>${e.to}`)) throw new Error(`synonym ${e.from} -> ${e.to} is not allowed`);
    const key = stemWord(e.from);
    const word = stemWord(e.to);
    if (word === key) continue;
    const list = index.get(key) ?? [];
    if (!list.some((x) => x.word === word)) list.push({ word, weight: e.weight, kinds: e.kinds ? new Set(e.kinds) : null });
    index.set(key, list);
  }
  for (const list of index.values()) list.sort((a, b) => b.weight - a.weight);
  return index;
}

export const SYNONYM_ENTRIES = Object.freeze(buildEntries());
const INDEX = buildSynonymIndex(SYNONYM_ENTRIES);
const NONE = Object.freeze([]);

/** The direct synonyms of a (stemmed) word, best first: [{ word, weight, kinds }]. Empty when it has none. Never expanded further. */
export const synonymsOf = (word) => INDEX.get(word) ?? NONE;
/** Does the word have any synonym at all? */
export const hasSynonyms = (word) => INDEX.has(word);
/** A synonym that names kinds applies only to a product of one of them; one that names none applies to every product. */
export const synonymApplies = (syn, kindId) => !syn.kinds || (kindId !== null && kindId !== undefined && syn.kinds.has(kindId));

/** Flat view, word -> [words], for the type-ahead (client/src/lib/suggest.js): direction kept, weights dropped. */
export const LOCAL_SYNONYMS = (() => {
  const out = {};
  for (const e of SYNONYM_ENTRIES) (out[e.from] ??= []).push(e.to);
  return out;
})();
