import { items } from "../../api/index.js";

export const savedIds = (entries) => [...new Set(entries.map((e) => e.itemId))].sort();

export const savedQueryOptions = (ids) => ({
  queryKey: ["saved", ids],
  queryFn: () => items.getSaved(ids),
  staleTime: 30_000
});
