import { create } from "zustand";

export const useImageQuery = create((set) => ({
  file: null,
  url: null,
  token: 0,
  setFile: (file) =>
    set((state) => {
      if (state.url) URL.revokeObjectURL(state.url);
      return { file, url: file ? URL.createObjectURL(file) : null, token: state.token + 1 };
    }),
  clear: () =>
    set((state) => {
      if (state.url) URL.revokeObjectURL(state.url);
      return { file: null, url: null, token: state.token + 1 };
    })
}));

export function imageFromPaste(event) {
  const items = event.clipboardData?.items ?? [];
  for (const item of items) {
    if (item.kind === "file" && item.type.startsWith("image/")) return item.getAsFile();
  }
  return null;
}
