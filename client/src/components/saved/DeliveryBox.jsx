import { useId } from "react";
import { t } from "../../i18n/index.js";
import { useDeliveryChoice } from "../../stores/deliveryChoice.js";
import { fill } from "./model.js";
import styles from "./ShopGroup.module.css";

const kes = (n) => Number(n).toLocaleString("en-KE", { maximumFractionDigits: 2 });

export function deliveryText({ info, quote }) {
  const bands = info?.source === "item" ? [] : info?.bands ?? [];
  if (quote.kind === "pickup" || quote.kind === "outside") return t("delivery.pickupOnlyHere");
  if (quote.kind === "delivers") return quote.fee == null ? t("delivery.inside") : quote.fee === 0 ? t("delivery.insideFree") : fill("delivery.insideFee", { fee: kes(quote.fee) });
  if (bands.length) {
    const lowest = Math.min(...bands.map((b) => b.fee));
    return lowest === 0 ? t("delivery.free") : fill("delivery.fromFee", { fee: kes(lowest) });
  }
  return info?.fee === 0 ? t("delivery.free") : info?.fee != null ? fill("delivery.fee", { fee: kes(info.fee) }) : t("delivery.available");
}

// The shop box's delivery line, the way to choose delivery, and why a minimum order is not met. Nothing here ever disables sending.
export default function DeliveryBox({ businessId, delivery }) {
  const uid = useId();
  const chosen = useDeliveryChoice((s) => s.choice[businessId] ?? null);
  const setChoice = useDeliveryChoice((s) => s.setChoice);
  if (!delivery.info) return null;
  const { quote } = delivery;
  return (
    <div className={styles.delivery} data-testid="saved-delivery">
      <p className={styles.deliveryLine}>{deliveryText(delivery)}</p>
      {quote.short > 0 && quote.kind !== "outside" && quote.kind !== "pickup" && <p className={styles.note}>{fill("delivery.minShort", { amount: kes(quote.short) })}</p>}
      {quote.kind === "delivers" && (
        <fieldset className={styles.choice}>
          <legend className={styles.choiceLegend}>{t("delivery.choice")}</legend>
          {[["delivery", "delivery.choiceDelivery"], ["pickup", "delivery.choicePickup"]].map(([value, label]) => (
            <label key={value} className={styles.choiceOption}>
              <input type="radio" name={`${uid}-choice`} value={value} checked={chosen === value} onChange={() => setChoice(businessId, value)} />
              <span>{t(label)}</span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
