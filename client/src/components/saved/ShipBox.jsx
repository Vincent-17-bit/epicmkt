import { shipSummary } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import { shipPills } from "../item/ShipBadge.jsx";
import styles from "./ShopGroup.module.css";

// The shop box's overseas lines: where the shop ships, and which saved items have a limit. Nothing unless the seller set something.
export default function ShipBox({ shop, items }) {
  const shopPills = shipPills(shipSummary({ shop }));
  const limited = items
    .map((item) => ({ item, pills: shipPills(shipSummary({ shop, item })).filter((p) => p.tone !== "info") }))
    .filter((x) => x.pills.length > 0);
  if (!shopPills.length && !limited.length) return null;
  return (
    <div className={styles.delivery} data-testid="saved-ship">
      {shopPills.map((p) => <p key={p.tone} className={styles.deliveryLine}>{p.text}</p>)}
      {limited.map(({ item, pills }) => <p key={item.key} className={styles.note}>{`${item.name}: ${pills.map((p) => p.text).join(". ")}`}</p>)}
    </div>
  );
}
