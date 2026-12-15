import { useQuery } from "@tanstack/react-query";
import api from "../api/index.js";
import { setShopCurrencies } from "./shopMoney.js";

/** Loads which shops price in USD (once, for the whole admin) so item prices read in the right currency. Never an error: no data means KES. */
export function useShopCurrencies() {
  return useQuery({
    queryKey: ["shop-currencies"],
    queryFn: async () => {
      const map = await api.getShopCurrencies();
      setShopCurrencies(map);
      return map;
    },
    staleTime: 5 * 60_000,
    retry: false
  });
}
