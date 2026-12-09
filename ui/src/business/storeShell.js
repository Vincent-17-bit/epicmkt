const KEY = (id) => `epicmkt:offer-strip:${id}`;

export const stripDismissed = (id) => {
  try {
    return window.localStorage.getItem(KEY(id)) === "1";
  } catch {
    return false;
  }
};

export const dismissStrip = (id) => {
  try {
    window.localStorage.setItem(KEY(id), "1");
  } catch {
    return;
  }
};

export const stripText = (business) => {
  const text = typeof business?.announcement === "string" ? business.announcement.trim() : "";
  return text.split(/\r?\n/)[0];
};

export const tabsFor = ({ hasOffers }) => [
  { key: "products", label: "Products", target: "services" },
  ...(hasOffers ? [{ key: "offers", label: "Offers", target: "offers" }] : []),
  { key: "about", label: "About", target: "about" }
];

export const activeTab = (tabs, tops, line) => {
  let current = tabs[0]?.key ?? null;
  let best = -Infinity;
  for (const tab of tabs) {
    const top = tops[tab.target];
    if (typeof top === "number" && top <= line && top > best) {
      best = top;
      current = tab.key;
    }
  }
  return current;
};

export const scrollToTarget = (id, offset, root = document) => {
  const node = root.getElementById(id);
  if (!node) return false;
  const top = node.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: "auto" });
  return true;
};

export const followPlaceholder = () => ({ count: null, label: "— followers", disabled: true });

export const pastHero = (bottom, offset) => typeof bottom === "number" && bottom <= offset;
