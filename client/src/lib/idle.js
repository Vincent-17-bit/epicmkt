export const whenIdle = (timeout = 3000) =>
  new Promise((resolve) => {
    if (typeof window === "undefined" || import.meta.env?.MODE === "test") return resolve();
    const done = () => (document.readyState === "complete" ? resolve() : window.addEventListener("load", () => resolve(), { once: true }));
    if (window.requestIdleCallback) window.requestIdleCallback(done, { timeout });
    else setTimeout(done, 1500);
  });

export const whenActive = (timeout = 20000) =>
  new Promise((resolve) => {
    if (typeof window === "undefined" || import.meta.env?.MODE === "test") return resolve();
    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    const finish = () => {
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, finish));
      resolve();
    };
    const timer = setTimeout(finish, timeout);
    events.forEach((name) => window.addEventListener(name, finish, { once: true, passive: true }));
  });
