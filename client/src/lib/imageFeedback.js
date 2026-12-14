const ENDPOINT = "/api/image-feedback";

export function newSearchId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const hex = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${hex(3)}-${hex(12)}`;
}

export const layoutOf = ({ lead, groups }) => (lead ? "best" : groups.length ? "chips" : "closest");

export function sendFeedback({ searchId, event, rank, layout, item }, send = globalThis.fetch) {
  if (!searchId || !item?.id || typeof send !== "function") return;
  try {
    const pending = send(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ searchId, event, rank, layout, itemId: item.id }),
      keepalive: true
    });
    pending?.catch?.(() => {});
  } catch {
    return;
  }
}
