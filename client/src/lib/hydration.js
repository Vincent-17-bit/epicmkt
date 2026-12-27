const FLAG = "epic-no-hydrate";
const LOCAL_KEYS = ["epicmkt.currency", "epicmkt.saved.v1", "epicmkt.town", "epicmkt.geo.off", "epicmkt-theme", "epicmkt-shoe-system"];

const read = (storage, key) => {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

const hasFlashMemory = () => {
  try {
    return Object.keys(localStorage).some((key) => key.startsWith("epic-flash-seen:"));
  } catch {
    return false;
  }
};

export const shouldHydrate = (container) =>
  container.hasChildNodes() &&
  !read(sessionStorage, FLAG) &&
  !LOCAL_KEYS.some((key) => read(localStorage, key) !== null) &&
  !hasFlashMemory();

export const isHydrationError = (error) => /hydrat|Minified React error #(418|423|425)\b/i.test(String(error?.message ?? error));

export const retryWithoutShell = () => {
  try {
    if (read(sessionStorage, FLAG)) return false;
    sessionStorage.setItem(FLAG, "1");
    window.location.reload();
    return true;
  } catch {
    return false;
  }
};
