// Small pure helpers shared by model.js, the steps registry and the quality-check registry.
// They live here (not in model.js) so those files can import them without importing each other.

import { parseTyped } from "@epicmkt/shared";

export const PRICED = ["fixed", "from", "range"];

// What the seller typed, as a stored amount in the SHOP's currency (shillings or cents), or null. The name is historical.
export const parseKes = (raw) => parseTyped(raw).value ?? null;

export const filled = (s) => String(s ?? "").trim().length > 0;
