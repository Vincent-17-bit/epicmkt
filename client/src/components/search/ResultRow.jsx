import ProductTile from "../cards/ProductTile.jsx";
import styles from "./ProductSearch.module.css";

export const itemHref = (item, valueId = null) => `/b/${item.business?.slug ?? item.businessSlug}/i/${encodeURIComponent(item.id)}${valueId ? `?v=${encodeURIComponent(valueId)}` : ""}`;

// A service is not picked up: it is done at the shop, or the shop comes to you.
function serviceLine(item) {
  const town = item.business?.town;
  if (item.search?.comesToYou) return { kind: "delivery", text: town ? `Comes to you · ${town}` : "Comes to you" };
  return { kind: "pickup", text: town ? `At the shop · ${town}` : "At the shop" };
}

/**
 * One search result: the site's product card, with what a buyer compares in search added from the item itself: its
 * facts ("Bluetooth · 60 W"), its colours, how it can be had (delivery icons, products only), and a "See options" / "View item" button. No cart. `compact` leaves the button off, so the whole card is the link and every card is the homepage card's size (image search).
 * Products and services are different listings: a service never shows stock ("Only 3 left" means nothing for a haircut),
 * and says where it is done instead of "Pick up".
 */
export default function ResultRow({ item, position, onOpen, compact = false }) {
  const service = item.search?.listing === "service";
  const shown = service && (item.availability === "limited_stock" || item.stockLeft) ? { ...item, availability: "available", stockLeft: null } : item;
  return (
    <li className={styles.cell}>
      <ProductTile
        item={shown}
        href={itemHref(item, item.variantParam ?? null)}
        facts={item.search?.facts ?? null}
        swatches={item.swatches ?? null}
        delivery={service ? serviceLine(item) : null}
        fulfilment={!service}
        cta={compact ? undefined : item.hasOptions ? "See options" : service ? "View service" : "View item"}
        titleLines={3}
        priority={position <= 4}
        onClick={() => onOpen?.(item, position)}
      />
    </li>
  );
}
