import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { flash } from "../api/index.js";
import { useGeoStore } from "../stores/geo.js";
import { useLiveSales } from "./useCountdown.js";

const EMPTY = [];

// One store's strip (businessId given) is the same sales whoever and wherever the visitor is: the distance to the store it is already
// on says nothing new. So it neither waits for nor refetches on the visitor's location. That refetch, when the location arrived a moment
// after the page, was a second round trip for an identical answer. The home and category strips still use it for "nearest".
export function useFlashStrip({ businessId = null, businessSlug = null, categoryId = null, limit = 10 } = {}) {
  const coords = useGeoStore((s) => s.coords);
  const origin = businessId ? null : coords ?? null;
  const query = useQuery({
    queryKey: ["flash-strip", businessId, categoryId, limit, origin?.lat ?? null, origin?.lng ?? null],
    queryFn: () => flash.list({ businessId, businessSlug, categoryId, limit, sort: "ending", origin }),
    // The location arriving changes the key (the home strip sorts by nearest): keep the cards on screen meanwhile, no skeleton flash.
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true
  });
  const live = useLiveSales(query.data?.items ?? EMPTY);
  return { ...query, entries: live, total: query.data?.total ?? 0 };
}
