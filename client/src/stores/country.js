import { create } from "zustand";
import { COUNTRIES } from "@epicmkt/shared";
import { useGeoStore } from "./geo.js";

const KEY = "epicmkt.country";
const valid = (code) => COUNTRIES.some((c) => c.code === code);
const read = () => {
  try {
    const v = localStorage.getItem(KEY);
    return valid(v) ? v : null;
  } catch {
    return null;
  }
};

export const useCountryStore = create((set) => ({
  chosen: read(),
  choose: (code) => {
    const next = valid(code) ? code : null;
    try {
      if (next) localStorage.setItem(KEY, next);
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode: the choice lasts for this visit */
    }
    set({ chosen: next });
  }
}));

// Kenya's rough box: a saved Kenyan town or a fix inside it is Kenya. Anything else asks the buyer, who can always pick.
const inKenya = (p) => p && p.lat >= -4.8 && p.lat <= 5.1 && p.lng >= 33.8 && p.lng <= 41.95;

/** The buyer's country: what they picked, else Kenya when their known location is in Kenya, else null. */
export function useBuyerCountry() {
  const chosen = useCountryStore((s) => s.chosen);
  const choose = useCountryStore((s) => s.choose);
  const where = useGeoStore((s) => s.exact ?? s.coords ?? null);
  return { country: chosen ?? (inKenya(where) ? "KE" : null), choose, picked: chosen !== null };
}
