import { items } from "../../api/index.js";

export const savedIds = (entries) => [...new Set(entries.map((e) => e.itemId))].sort();

/** The shops the saved lines belong to (every line remembers its shop), so their data can be read beside the items, not after them. */
export const savedShopIds = (entries) => [...new Set(entries.map((e) => e.businessId).filter(Boolean))].sort();

// The key is the ids alone: the shops are only a head start for the read, and the same ids always give the same answer.
export const savedQueryOptions = (ids, shopIds = []) => ({
  queryKey: ["saved", ids],
  queryFn: () => items.getSaved(ids, { shopIds }),
  staleTime: 30_000
});
