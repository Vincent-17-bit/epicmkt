import { cardItemOf } from "@epicmkt/ui";
import ProductTile from "./ProductTile.jsx";

export default function StoreItemCard({ svc, business, onSelect, ribbon, minimal }) {
  return (
    <ProductTile
      item={cardItemOf(svc, business)}
      ribbon={ribbon}
      minimal={minimal}
      hideStore
      onClick={(e) => {
        e.preventDefault();
        onSelect?.();
      }}
    />
  );
}
