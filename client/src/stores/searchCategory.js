import { create } from "zustand";
import { useRouteCategory } from "../hooks/useRouteCategory.js";

export const useSearchCategory = create((set) => ({
  picked: undefined,
  pick: (id) => set({ picked: id }),
  reset: () => set({ picked: undefined })
}));

export function useEffectiveCategory() {
  const route = useRouteCategory();
  const picked = useSearchCategory((s) => s.picked);
  return picked === undefined ? route : picked;
}
