import { ItemCard as Card } from "@epicmkt/ui";
import { t } from "../../i18n/index.js";
import FlashChip from "../flash/FlashChip.jsx";
import { useSaveAction } from "../saved/useSave.js";

const labels = { was: null };

export default function ItemCard({ item, onSelect, className = "", save = true, ribbon = null, compact = false, steady = false }) {
  // The Save heart, beside the card's button (never inside it).
  const action = useSaveAction(save ? item : null);
  return (
    <Card
      item={item}
      action={action ?? undefined}
      onSelect={onSelect}
      className={className}
      ribbon={ribbon}
      compact={compact}
      steady={steady}
      labels={{ ...labels, was: t("item.was"), from: t("item.from"), lowStock: t("item.lowStock"), onlyLeft: t("item.onlyLeft"), offerChip: { offer: t("offer.chip"), more: t("offer.more") } }}
      renderFlash={(chipClass) => <FlashChip endsAt={item.flash.sale.endsAt} className={chipClass} />}
    />
  );
}
