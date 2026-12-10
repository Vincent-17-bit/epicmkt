import { schemaTolerantFetch } from "@epicmkt/shared";

// One switch for the whole browser app: "the database has no currency columns yet" (see shared/src/money/schema.js). It is remembered for this
// browser session only, so the first visit after the database catches up uses the full feature again.
const KEY = "epicmkt.schema.single-currency";
const read = () => {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

const state = { legacy: read() };
const listeners = new Set();

export const isLegacySchema = () => state.legacy;
export const onLegacySchema = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const tell = () => {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage blocked: the switch lasts for this page only.
  }
  for (const fn of listeners) fn();
};

/** fetch for the data client: repeats a request the database refuses for a missing currency column, without it. */
export const guardedFetch = schemaTolerantFetch((...args) => fetch(...args), state, tell);
