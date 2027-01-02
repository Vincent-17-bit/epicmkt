import { create } from "zustand";

// The heart was tapped and the history entry that keeps the drawer open is not written yet. Writing it redraws the whole
// page, which is slow on a phone, so the drawer is shown first and the entry follows one frame later.
export const useSavedOpening = create(() => ({ opening: false }));

let frame = 0;
let timer = 0;

export function endSavedOpening() {
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  if (useSavedOpening.getState().opening) useSavedOpening.setState({ opening: false });
}

/** Shows the drawer now and runs `commit` once the screen has painted it. */
export function beginSavedOpening(commit) {
  endSavedOpening();
  useSavedOpening.setState({ opening: true });
  frame = requestAnimationFrame(() => {
    timer = setTimeout(commit, 0);
  });
}
