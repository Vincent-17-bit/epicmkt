import { create } from "zustand";

const KEY = "epicmkt.deliveryChoice";

const read = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return raw && typeof raw === "object" ? Object.fromEntries(Object.entries(raw).filter(([, v]) => v === "delivery" || v === "pickup")) : {};
  } catch {
    return {};
  }
};

const write = (choice) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    return;
  }
};

// What the buyer chose for each shop: "delivery" or "pickup". Nothing chosen means the message says nothing about delivery.
export const useDeliveryChoice = create((set, get) => ({
  choice: read(),
  subtotal: null,
  setChoice: (businessId, value) => {
    const next = { ...get().choice, [businessId]: value };
    write(next);
    set({ choice: next });
  },
  setSubtotal: (subtotal) => set({ subtotal: Number.isFinite(subtotal) ? subtotal : null })
}));
