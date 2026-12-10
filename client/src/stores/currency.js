import { create } from "zustand";
import { SUPPORTED_CURRENCIES, currencyOf, ratesState, readRates, resolveDisplayCurrency, setMoneyDisplay } from "@epicmkt/shared";
import { getConnectionCountry, getCurrencyRates } from "../api/currency.js";
import { isLegacySchema, onLegacySchema } from "../api/schemaGuard.js";

// The visitor's display currency. A PREFERENCE, not a location: see resolveDisplayCurrency in shared/src/money/display.js.
//
// The choice and the last good rates are kept on the device, so the first screen already shows the right currency and a converted
// price without waiting for the network. Stored rates are checked again on every read: a snapshot older than the limit is dropped,
// so an offline phone never shows an old conversion as if it were current.
const CHOICE_KEY = "epicmkt.currency";
const RATES_KEY = "epicmkt.fx";
const HINT_KEY = "epicmkt.currency.hint";

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode or storage blocked: the choice lasts for this visit only.
  }
};

const savedChoice = () => {
  const v = read(CHOICE_KEY);
  return v && SUPPORTED_CURRENCIES.includes(v) ? v : null;
};

const savedRates = () => {
  try {
    const snap = readRates(JSON.parse(read(RATES_KEY) ?? "null"));
    return snap && ratesState(snap) !== "expired" ? snap : null;
  } catch {
    return null;
  }
};

const browserLocale = () => {
  if (typeof navigator === "undefined") return null;
  const list = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
  // The first language that names a region ("en-KE"); a bare "en" says nothing about where the visitor is.
  return list.find((l) => /[-_][A-Za-z]{2}$/.test(l)) ?? null;
};

const initial = (() => {
  // A database without the currency columns shows every price in KES, whatever was chosen before (see api/schemaGuard.js).
  if (isLegacySchema()) return { currency: "KES", source: "default", rates: null };
  const saved = savedChoice();
  // No connection answer yet on the first screen, so a language alone cannot move a visitor off KES (see resolveDisplayCurrency).
  const first = resolveDisplayCurrency({ saved, locale: browserLocale() });
  return { currency: first.currency, source: first.source, rates: savedRates() };
})();
setMoneyDisplay({ currency: initial.currency, rates: initial.rates });

export const useCurrencyStore = create((set, get) => ({
  currency: initial.currency,
  // saved | locale | ip | default: how the currency was decided. Anything but "saved" is a guess the visitor can correct.
  source: initial.source,
  rates: initial.rates,
  // True when the database cannot do other currencies yet: the currency chip is hidden and everything is in KES.
  legacy: isLegacySchema(),
  // Bumped whenever a price on screen may read differently, so the page redraws its prices.
  version: 0,
  hintDismissed: read(HINT_KEY) === "1",

  /** The visitor chooses a currency. It sticks, and no later guess overrides it. */
  choose: (code) => {
    if (get().legacy) return;
    const currency = currencyOf(code);
    write(CHOICE_KEY, currency);
    setMoneyDisplay({ currency });
    set((s) => ({ currency, source: "saved", version: s.version + 1 }));
  },

  /** Forget the choice and guess again (language and connection). */
  reset: async () => {
    write(CHOICE_KEY, null);
    set({ source: "default" });
    await get().start({ force: true });
  },

  dismissHint: () => {
    write(HINT_KEY, "1");
    set({ hintDismissed: true });
  },

  /** Once per visit: load the rates, and when nothing was chosen, ask what the connection suggests. Never throws. */
  start: async ({ force = false } = {}) => {
    if (get().legacy) return;
    const state = get();
    const needGuess = force || state.source !== "saved";
    const [rates, country] = await Promise.all([
      getCurrencyRates().catch(() => null),
      // The connection is only asked when the language has not already said Kenya: one Kenya signal is enough.
      needGuess && !(browserLocale() ?? "").toUpperCase().endsWith("KE") ? getConnectionCountry() : Promise.resolve(null)
    ]);
    const next = {};
    if (rates) {
      write(RATES_KEY, JSON.stringify(rates));
      next.rates = rates;
    }
    if (needGuess) {
      const guess = resolveDisplayCurrency({ locale: browserLocale(), ipCountry: country });
      if (guess.source !== "default" || get().source === "default") Object.assign(next, { currency: guess.currency, source: guess.source });
    }
    if (!Object.keys(next).length) return;
    setMoneyDisplay({ ...(next.currency ? { currency: next.currency } : {}), ...(next.rates ? { rates: next.rates } : {}) });
    set((s) => ({ ...next, version: s.version + 1 }));
  }
}));

// The database turned out not to have the currency columns: everything goes back to KES, at once, on every open page.
onLegacySchema(() => {
  setMoneyDisplay({ currency: "KES" });
  useCurrencyStore.setState((s) => ({ legacy: true, currency: "KES", source: "default", version: s.version + 1 }));
});
