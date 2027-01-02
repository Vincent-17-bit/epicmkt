// Keeping an open or installed app on the newest version without ever taking it from under someone who is using it.

export const CHECK_EVERY_MS = 5 * 60 * 1000;
export const AWAY_LONG_MS = 10 * 60 * 1000;

const typed = new Set();
const remember = (event) => {
  if (event.target instanceof Element) typed.add(event.target);
};
if (typeof document !== "undefined") {
  document.addEventListener("input", remember, true);
  document.addEventListener("change", remember, true);
}

const holdsSomething = (field) => {
  if (!field.isConnected) return false;
  if (field.type === "checkbox" || field.type === "radio") return field.checked !== field.defaultChecked;
  if (field.isContentEditable) return Boolean(field.textContent?.trim());
  return Boolean(field.value);
};

/** True while a reload would lose something: typed or chosen input, an open window, or something playing. */
export function isBusy() {
  if ([...typed].some(holdsSomething)) return true;
  const dialogs = document.querySelectorAll('[aria-modal="true"], dialog[open]');
  if ([...dialogs].some((el) => !el.closest('[hidden], [inert], [aria-hidden="true"]'))) return true;
  return [...document.querySelectorAll("video, audio")].some((media) => !media.paused && !media.muted);
}
