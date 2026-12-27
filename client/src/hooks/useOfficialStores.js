import { useQuery } from "@tanstack/react-query";
import { loadOfficialStores, officialFrom, peekOfficialStores } from "../api/officialStores.js";

const NONE = officialFrom([]);

/** The stores that are the official seller of their brand: { all, brands }. One shared read; empty until it arrives. */
export function useOfficialStores() {
  const { data } = useQuery({ queryKey: ["official-stores"], queryFn: loadOfficialStores, staleTime: 5 * 60_000, gcTime: 30 * 60_000, retry: false, initialData: peekOfficialStores, initialDataUpdatedAt: 0 });
  return data ?? NONE;
}
