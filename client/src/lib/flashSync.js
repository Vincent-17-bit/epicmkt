export const FLASH_QUERY_KEYS = [
  ["flash-strip"],
  ["flash-page"],
  ["flash-facets"],
  ["item"],
  ["store-selective"],
  ["business"],
  ["businesses"]
];

// A whole store is nine reads. The flash realtime channel fires on every change and a safety poll runs every 30 s, so an open store
// page must not be rebuilt each time: it is marked old and read again the next time the shopper comes back to it.
const LAZY = new Set(["business"]);

export const invalidateFlash = (queryClient) => {
  FLASH_QUERY_KEYS.forEach((queryKey) => queryClient.invalidateQueries(LAZY.has(queryKey[0]) ? { queryKey, refetchType: "none" } : { queryKey }));
};
