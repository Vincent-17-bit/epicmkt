// The admin's choice: is a seller message marked read as soon as it is opened, or only when they say so?
// Kept on this device. Messages and the notification bell both follow it.
import { useSyncExternalStore } from "react";

const KEY = "epicmkt-admin-read-on-open";
const listeners = new Set();
let memory = true; // used when the browser refuses storage

export function getReadOnOpen() {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === null ? memory : saved === "1";
  } catch {
    return memory;
  }
}

export function setReadOnOpen(value) {
  memory = Boolean(value);
  try {
    localStorage.setItem(KEY, memory ? "1" : "0");
  } catch {
    // the choice still holds for this visit
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useReadOnOpen = () => useSyncExternalStore(subscribe, getReadOnOpen);
