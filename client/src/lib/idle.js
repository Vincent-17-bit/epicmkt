export const whenIdle = (timeout = 3000) =>
  new Promise((resolve) => {
    if (typeof window === "undefined" || import.meta.env?.MODE === "test") return resolve();
    const done = () => (document.readyState === "complete" ? resolve() : window.addEventListener("load", () => resolve(), { once: true }));
    if (window.requestIdleCallback) window.requestIdleCallback(done, { timeout });
    else setTimeout(done, 1500);
  });
