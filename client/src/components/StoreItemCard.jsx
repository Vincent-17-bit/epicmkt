import { cardItemOf } from "@epicmkt/ui";
import ItemCard from "./ItemCard.jsx";

export default function StoreItemCard({ svc, business, onSelect, ribbon, compact }) {
  return <ItemCard item={cardItemOf(svc, business)} onSelect={onSelect} ribbon={ribbon} compact={compact} steady />;
}
