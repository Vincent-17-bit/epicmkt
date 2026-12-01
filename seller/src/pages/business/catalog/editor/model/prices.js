// Slice "prices": owns these form keys. See ../README.md for how to add a slice.
export const pricesSlice = {
  id: "prices",
  keys: ["priceType", "price", "priceMax", "salePrice", "unit", "measureMin", "measureStep", "availability", "trackStock", "stockCount", "lowStockThreshold", "showStockCount", "tiers", "variants" /* variants are saved by the options slice too */],
  // Optional: handle slice-specific actions. Return the next form, or undefined to fall through to the default patch.
  reduce: () => undefined,
};
