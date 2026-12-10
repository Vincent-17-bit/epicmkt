import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBolt } from "@fortawesome/free-solid-svg-icons";
import { useCountdownLabel, useUrgency } from "../hooks/useCountdown.js";
import { formatMoney, moneyDigits } from "@epicmkt/shared";
import { formatEndsAt, urgencyLabel } from "../lib/flash.js";
import { t } from "../i18n/index.js";
import CountdownTiles from "./CountdownTiles.jsx";
import FuseBar from "./FuseBar.jsx";
import styles from "./FlashBanner.module.css";

export default function FlashBanner({ flash, pricing, unit, bannerRef, ended = false }) {
  const { sale } = flash;
  const urgency = useUrgency(sale.endsAt);
  const remaining = useCountdownLabel(sale.endsAt);
  const saving = pricing && pricing.savings > 0;
  const money = pricing ? moneyDigits(pricing.salePrice, pricing.currency) : null;

  return (
    <div className={styles.wrap}>
      <section ref={bannerRef} className={styles.banner} data-urgency={urgency} data-ended={ended ? "true" : "false"} aria-label={t("item.flash")}>
        <div className={styles.text}>
          <div className={styles.top}>
            <span className={styles.label}>
              <FontAwesomeIcon icon={faBolt} aria-hidden="true" />
              {urgencyLabel(urgency)}
            </span>
            {sale.headline && <span className={styles.headline}>{sale.headline}</span>}
          </div>
          <p className={styles.ends}>
            {t("flash.endsOn")} {formatEndsAt(sale.endsAt)}
          </p>
        </div>
        <div className={styles.timer}>
          <CountdownTiles endsAt={sale.endsAt} variant="banner" />
        </div>
        <span className="sr-only" role="status">
          {remaining}
        </span>
        <FuseBar startsAt={sale.startsAt} endsAt={sale.endsAt} spark={false} className={styles.fuse} />
      </section>

      {pricing && (
        <div className={styles.panel}>
          <p className={styles.price}>
            <span className={styles.cur}>{money.converted ? `≈ ${money.currency}` : money.currency}</span>
            {money.digits}
            {unit && <span className={styles.unit}> / {unit}</span>}
          </p>
          {saving && (
            <p className={styles.was}>
              <s>
                <span className="sr-only">{t("item.was")} </span>
                {formatMoney(pricing.regularPrice, pricing.currency)}
              </s>
              <span className={styles.saved}>
                {t("flash.youSave")} {formatMoney(pricing.savings, pricing.currency)} ({pricing.discountPercent}%)
              </span>
            </p>
          )}
          {sale.quantityNote && <span className={styles.note}>{sale.quantityNote}</span>}
        </div>
      )}
    </div>
  );
}
