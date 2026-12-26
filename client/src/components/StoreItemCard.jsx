import { memo } from "react";
import { cardItemOf } from "@epicmkt/ui";
import ProductTile from "./ProductTile.jsx";

function StoreItemCard({ svc, business, onSelect, ribbon, minimal, save }) {
  return (
    <ProductTile
      item={cardItemOf(svc, business)}
      ribbon={ribbon}
      minimal={minimal}
      save={save}
      hideStore
      onClick={(e) => {
        e.preventDefault();
        onSelect?.();
      }}
    />
  );
}

// The store page rebuilds its `business` object every minute (open/closed status) and on every refresh, and a click handler is new on each
// render. A card only uses the shop's id, slug, name and category, so it redraws only when its own product or those change: a store of
// many products no longer repaints every card each minute.
const same = (a, b) =>
  a.svc === b.svc && a.ribbon === b.ribbon && a.minimal === b.minimal && a.save === b.save &&
  a.business?.id === b.business?.id && a.business?.slug === b.business?.slug && a.business?.name === b.business?.name && a.business?.categoryId === b.business?.categoryId;

export default memo(StoreItemCard, same);
