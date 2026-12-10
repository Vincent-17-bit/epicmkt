// Keeps the site working when the code is newer than the database.
//
// The multi-currency release adds `currency` and `country` to the public views and one argument (`p_price_currency`) to two search functions.
// If a deploy ever reaches a database that does not have them yet (a migration not run, or run late), a request that asks for them is refused
// by the database and a whole page would say "could not load". Instead, the first refusal that names one of them switches the app into
// "single currency" mode: the same request is repeated without those names, every price is the shop's own KES price (what it was before the
// release), and the currency chip is hidden. Nothing else changes, and nothing is lost: when the database has caught up, the next visit
// (the switch is remembered for one browser session only) uses the full feature again.

const COLUMNS = new Set(["currency", "country"]);
const PARAMS = new Set(["p_price_currency"]);

// Splits a select list on the commas that are not inside parentheses: "id,business:businesses(id,currency),price".
function topLevel(list) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of list) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const bare = (token) => token.trim().replace(/^[^:]+:/, "");

/** A url/path with `currency` and `country` taken out of its select list (nothing else is touched). */
export function withoutCurrencyColumns(url) {
  const text = String(url);
  const m = /([?&])select=([^&]*)/.exec(text);
  if (!m) return text;
  const encoded = m[2].includes("%");
  let list = m[2];
  try {
    if (encoded) list = decodeURIComponent(list);
  } catch {
    return text;
  }
  const kept = topLevel(list).filter((t) => !COLUMNS.has(bare(t)));
  if (kept.length === topLevel(list).length || kept.length === 0) return text;
  const next = kept.join(",");
  return text.slice(0, m.index) + m[1] + "select=" + (encoded ? encodeURIComponent(next) : next) + text.slice(m.index + m[0].length);
}

/** A JSON body for a function call, without the arguments the older function does not have. */
export function withoutCurrencyParams(body) {
  if (typeof body !== "string") return body;
  try {
    const o = JSON.parse(body);
    if (!o || typeof o !== "object" || Array.isArray(o)) return body;
    let changed = false;
    for (const k of Object.keys(o)) if (PARAMS.has(k)) { delete o[k]; changed = true; }
    return changed ? JSON.stringify(o) : body;
  } catch {
    return body;
  }
}

/** Does a refusal from the database say a currency column or argument is missing (and not, say, a bad value or a lost connection)? */
export function missingCurrencySchema(status, text) {
  if (status !== 400 && status !== 404) return false;
  const t = String(text ?? "");
  if (!/currency|country/i.test(t)) return false;
  return /42703|42883|PGRST20[24]|does not exist|schema cache|could not find/i.test(t);
}

/**
 * Wraps a fetch so a request the database refuses for a missing currency column/argument is repeated once without it.
 * `state` is { legacy: boolean }; `onLegacy` is told the first time it flips. Only data requests (/rest/v1/) are looked at.
 */
export function schemaTolerantFetch(base, state, onLegacy = () => {}) {
  const strip = (input, init) => {
    if (typeof input !== "string") return [input, init];
    const url = withoutCurrencyColumns(input);
    const body = init && "body" in init ? withoutCurrencyParams(init.body) : undefined;
    return [url, body === undefined || body === init.body ? init : { ...init, body }];
  };
  return async (input, init) => {
    const isRest = typeof input === "string" && input.includes("/rest/v1/");
    if (!isRest) return base(input, init);
    if (state.legacy) return base(...strip(input, init));
    const res = await base(input, init);
    if (res.ok || (res.status !== 400 && res.status !== 404)) return res;
    let text = "";
    try {
      text = await res.clone().text();
    } catch {
      return res;
    }
    if (!missingCurrencySchema(res.status, text)) return res;
    // The database does not know currency yet: switch for good (even when this exact request has nothing to leave out, such as the rates call).
    state.legacy = true;
    onLegacy();
    const [url, again] = strip(input, init);
    return url === input && again === init ? res : base(url, again);
  };
}
