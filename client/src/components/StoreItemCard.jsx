import { cardItemOf } from "@epicmkt/ui";
import ProductTile from "./ProductTile.jsx";

export default function StoreItemCard({ svc, business, onSelect, ribbon }) {
  return (
    <ProductTile
      item={cardItemOf(svc, business)}
      ribbon={ribbon}
      onClick={(e) => {
        e.preventDefault();
        onSelect?.();
      }}
    />
  );
}
