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

// "Later" is a real later: the message returns after half an hour, then two hours, then every six.
export const LATER_MS = [30 * 60 * 1000, 2 * 60 * 60 * 1000, 6 * 60 * 60 * 1000];
const LATER_KEY = "epicmkt:update-later";
let memory = null;

export function readLater() {
  try {
    const saved = JSON.parse(localStorage.getItem(LATER_KEY));
    // A record a day past its time belongs to an update long gone.
    return saved && Date.now() - saved.until < 24 * 60 * 60 * 1000 ? saved : null;
  } catch {
    return memory;
  }
}

export function putOff() {
  const count = (readLater()?.count ?? 0) + 1;
  memory = { count, until: Date.now() + LATER_MS[Math.min(count, LATER_MS.length) - 1] };
  try {
    localStorage.setItem(LATER_KEY, JSON.stringify(memory));
  } catch {
    /* kept for this visit only */
  }
  return memory;
}

export function forgetLater() {
  memory = null;
  try {
    localStorage.removeItem(LATER_KEY);
  } catch {
    /* nothing stored */
  }
}

/** The phone's own "data saver" setting, where the browser says. */
export const savingData = () => navigator.connection?.saveData === true;
