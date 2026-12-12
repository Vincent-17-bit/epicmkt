let deferred = null;
let installed = false;
const listeners = new Set();

const tell = () => listeners.forEach((fn) => fn());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event;
    tell();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    tell();
  });
}

export const isStandalone = () => {
  try {
    return window.matchMedia?.("(display-mode: standalone)").matches === true || window.navigator.standalone === true;
  } catch {
    return false;
  }
};

export const isIos = () => {
  try {
    const ua = window.navigator.userAgent ?? "";
    const touchMac = /Macintosh/.test(ua) && window.navigator.maxTouchPoints > 1;
    return /iPhone|iPad|iPod/.test(ua) || touchMac;
  } catch {
    return false;
  }
};

export const installStatus = () => {
  if (installed || isStandalone()) return "installed";
  if (deferred) return "ready";
  if (isIos()) return "ios";
  return "unavailable";
};

export const subscribeInstall = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export async function promptInstall() {
  const event = deferred;
  if (!event) return "unavailable";
  deferred = null;
  tell();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice?.outcome === "accepted" ? "accepted" : "dismissed";
  } catch {
    return "unavailable";
  }
}

export const resetInstallForTests = () => {
  deferred = null;
  installed = false;
};
