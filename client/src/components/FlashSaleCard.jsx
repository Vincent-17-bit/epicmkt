import { memo, useId, useRef } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faBolt, faCircleCheck, faQuoteLeft } from "@fortawesome/free-solid-svg-icons";
import { formatDistance, formatMoney, moneyDigits } from "@epicmkt/shared";
import { LazyImage, SaveButton } from "@epicmkt/ui";
import { useCardLife } from "../hooks/useCardLife.js";
import { useLiveStatus } from "../hooks/useLiveStatus.js";
import { useCountdownLabel, useUrgency } from "../hooks/useCountdown.js";
import { URGENCY, discountBadge, saleHref, urgencyLabel } from "../lib/flash.js";
import { motionAllowed } from "../lib/motion.js";
import { t } from "../i18n/index.js";
import { useSaveAction } from "./saved/useSave.js";
import CountdownTiles from "./CountdownTiles.jsx";
import FuseBar from "./FuseBar.jsx";
import Starburst from "./Starburst.jsx";
import styles from "./FlashSaleCard.module.css";

const kes = (n) => Number(n).toLocaleString("en-KE", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
const EMBERS = [8, 22, 38, 54, 70, 86];
// A store logo is a 32 px circle: 96 px covers 3x screens, 160 px anything beyond. The default 240-1600 px list would send a 480 px file.
const LOGO_WIDTHS = [96, 160];

function Embers() {
  return (
    <span className={styles.embers} aria-hidden="true">
      {EMBERS.map((left, index) => (
        <svg key={left} className={styles.ember} viewBox="0 0 10 10" style={{ left: `${left}%`, animationDelay: `${index * 0.7}s`, animationDuration: `${3.6 + (index % 3)}s` }}>
          <circle cx="5" cy="5" r="4" fill="currentColor" />
        </svg>
      ))}
    </span>
  );
}

function StoreRow({ business: source }) {
  const business = useLiveStatus(source);
  const distance = Number.isFinite(business.distanceKm) ? formatDistance(business.distanceKm) : null;
  return (
    <span className={styles.store}>
      <span className={styles.logo}>
        {business.logo ? <LazyImage src={business.logo} className={styles.logoImg} frameClassName={styles.logoFrame} width={96} widths={LOGO_WIDTHS} sizes="32px" /> : business.name.slice(0, 1)}
      </span>
      <span className={styles.storeName}>{business.name}</span>
      {business.verified && <FontAwesomeIcon icon={faCircleCheck} className={styles.verified} title={t("flash.verified")} aria-label={t("flash.verified")} />}
      {distance && <span className={styles.distance}>{distance}</span>}
      <span className={business.isOpen ? styles.open : styles.closed} title={business.statusLine ?? undefined}>
        <span className={styles.dot} aria-hidden="true" />
        {business.isOpen ? t("flash.open") : t("flash.closed")}
      </span>
    </span>
  );
}

function FlashSaleCard({ entry, size = "standard", priority = false }) {
  const ref = useRef(null);
  const { revealed, animate } = useCardLife(ref);
  const { sale, item, pricing, business } = entry;
  const urgency = useUrgency(sale.endsAt);
  const remaining = useCountdownLabel(sale.endsAt);
  const badge = discountBadge(sale.discount);
  const hero = size === "hero";
  const compact = size === "compact";
  // What the Saved list needs of a flash deal: the item, the shop's id and the price the deal gives.
  const uid = useId();
  const action = useSaveAction({ ...item, business, businessId: business?.id, businessSlug: business?.slug, pricing });

  // The sale is priced in the shop's currency; to a visitor in another one it is an estimate (≈).
  const cur = pricing.currency ?? item?.currency;
  const now = moneyDigits(pricing.salePrice, cur);
  const price = (
    <span className={styles.prices}>
      <span className={styles.sale}>
        <span className={styles.cur}>{now.converted ? `≈ ${now.currency}` : now.currency}</span>
        {now.digits}
      </span>
      {pricing.savings > 0 && (
        <s className={styles.was}>
          <span className="sr-only">{t("item.was")} </span>
          {moneyDigits(pricing.regularPrice, cur).digits}
        </s>
      )}
    </span>
  );

  const children = (
    <>
      <span className={styles.media}>
        <LazyImage fill src={item.imageUrl} className={styles.img} priority={priority} />
        <span className={styles.vignette} aria-hidden="true" />
        <span className={styles.sweep} aria-hidden="true" />
        {compact ? (
          <span className={styles.ribbon}>{badge.text}</span>
        ) : (
          <>
            <Starburst discount={sale.discount} currency={cur} className={styles.burst} />
            <span className={styles.boltChip} aria-hidden="true">
              <FontAwesomeIcon icon={faBolt} />
            </span>
          </>
        )}
        {hero && animate && motionAllowed() && <Embers />}
        {compact && (
          <span className={styles.timer}>
            <CountdownTiles endsAt={sale.endsAt} variant="chip" />
          </span>
        )}
      </span>

      {!compact && <FuseBar startsAt={sale.startsAt} endsAt={sale.endsAt} animate={animate} className={styles.fuse} />}

      {!compact && (
        <span className={styles.band} aria-hidden="true">
          {urgency !== URGENCY.URGENT && (
            <span className={styles.bandLabel}>
              <FontAwesomeIcon icon={faBolt} aria-hidden="true" />
              {urgencyLabel(urgency)}
            </span>
          )}
          <CountdownTiles endsAt={sale.endsAt} variant="card" />
        </span>
      )}

      <span className={styles.body}>
        <span className={styles.name}>{action ? <Link to={saleHref(entry)} className={styles.nameLink} draggable="false" id={`${uid}-n`} aria-labelledby={`${uid}-n ${uid}-p ${uid}-r`}>{item.name}</Link> : item.name}</span>
        {!compact && sale.headline && (
          <span className={styles.headline}>
            <FontAwesomeIcon icon={faQuoteLeft} aria-hidden="true" />
            <span>{sale.headline}</span>
          </span>
        )}
        {!compact && <StoreRow business={business} />}
        {action ? (
          <span className={styles.priceRow}>
            <span id={`${uid}-p`} className={styles.pricePart}>{price}</span>
            <SaveButton className={styles.heart} saved={action.saved} onToggle={action.onToggle} label={action.label} size={20} />
          </span>
        ) : (
          price
        )}
        <span className="sr-only" id={`${uid}-r`}>{remaining}</span>
        {!compact && (pricing.savings > 0 || sale.quantityNote) && (
          <span className={styles.tags}>
            {pricing.savings > 0 && (
              <span className={styles.save}>
                {t("flash.save")} {formatMoney(pricing.savings, cur)}
              </span>
            )}
            {sale.quantityNote && <span className={styles.note}>{sale.quantityNote}</span>}
          </span>
        )}
      </span>

      {!compact && (
        <span className={styles.cta}>
          {t("flash.viewDeal")}
          <FontAwesomeIcon icon={faArrowRight} className={styles.arrow} aria-hidden="true" />
        </span>
      )}
    </>
  );

  // With a Save heart the card is a div and the item's name is the link, stretched over the card (a button inside a link is invalid, and a tap
  // on the heart must never open the deal). Without one it is the one link it always was.
  if (action) {
    return (
      <div ref={ref} className={`${styles.card} ${styles.cardSave}`} data-card="" data-size={size} data-urgency={urgency} data-animate={animate ? "true" : "false"} data-revealed={revealed ? "true" : "false"}>
        {children}
      </div>
    );
  }

  return (
    <Link
      ref={ref}
      to={saleHref(entry)}
      className={styles.card}
      data-card=""
      data-size={size}
      data-urgency={urgency}
      data-animate={animate ? "true" : "false"}
      data-revealed={revealed ? "true" : "false"}
     
      draggable="false"
    >
      {children}
    </Link>
  );
}

export default memo(FlashSaleCard);
