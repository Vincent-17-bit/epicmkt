import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCommentDots, faEllipsis, faFlag, faPhone, faShareNodes, faStore } from "@fortawesome/free-solid-svg-icons";
import { formatDistance, telLink } from "@epicmkt/shared";
import { resizedUrl } from "@epicmkt/ui";
import { t } from "../../i18n/index.js";
import { useOfficialStores } from "../../hooks/useOfficialStores.js";
import { isOfficialItem } from "../../api/officialStores.js";
import { external } from "./links.js";
import styles from "./ItemDetail.module.css";

function More({ onShare, onReport }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const pick = (fn) => (e) => {
    setOpen(false);
    fn(e);
  };
  return (
    <div className={styles.moreWrap} ref={box}>
      <button type="button" className={styles.moreBtn} aria-haspopup="menu" aria-expanded={open} aria-label={t("item.more")} onClick={() => setOpen((o) => !o)}>
        <FontAwesomeIcon icon={faEllipsis} aria-hidden="true" />
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          <button type="button" role="menuitem" className={styles.menuItem} onClick={pick(onShare)}>
            <FontAwesomeIcon icon={faShareNodes} aria-hidden="true" />
            <span>{t("item.share")}</span>
          </button>
          <button type="button" role="menuitem" className={styles.menuItem} onClick={pick(onReport)}>
            <FontAwesomeIcon icon={faFlag} aria-hidden="true" />
            <span>{t("item.reportPrice")}</span>
          </button>
        </div>
      )}
    </div>
  );
}

// The "Sold by" card: who sells it, whether they are open, and the visit / chat / call actions, with share and report under "More".
export default function SoldFrom({ ctx }) {
  const { seller, business, item, sellerCount, distanceKm, chatHref, onVisit, onChat, onCall, onShare, onReport } = ctx;
  const officialShops = useOfficialStores();
  if (!seller) return null;
  const official = isOfficialItem(officialShops, business?.id ?? seller.id, item?.brand, item?.id);
  return (
    <section className={styles.sold} aria-label={t("item.soldBy")} id="item-store">
      <div className={styles.seller}>
        <span className={styles.logo}>
          {seller.logo ? <img src={resizedUrl(seller.logo, 160)} alt="" className={styles.logoImg} decoding="async" /> : seller.name.slice(0, 1)}
        </span>
        <div className={styles.sellerText}>
          <p className={styles.soldBy}>{t("item.soldBy")}</p>
          <p className={sellerCount > 0 ? `${styles.sellerName} ${styles.sellerNameCounted}` : styles.sellerName}>
            <span>{seller.name}</span>
            {seller.verified && (
              <FontAwesomeIcon icon={faCircleCheck} className={styles.verified} title={t("item.verified")} aria-label={t("item.verified")} />
            )}
            {Number.isInteger(sellerCount) && sellerCount > 0 && (
              <span className={styles.sellerCount}>{sellerCount === 1 ? "1 product" : `${sellerCount} products`}</span>
            )}
          </p>
          <p className={styles.sellerMeta}>
            {seller.townName}
            {Number.isFinite(distanceKm) && ` · ${formatDistance(distanceKm)}`}
          </p>
          {official && <p className={styles.official}>{t("item.official")}</p>}
          {!seller.isOpen && seller.statusLine && <p className={styles.sellerMeta}>{seller.statusLine}</p>}
        </div>
        <span className={seller.isOpen ? styles.open : styles.closed}>{seller.isOpen ? t("item.open") : t("item.closed")}</span>
      </div>

      <div className={styles.actions}>
        <Link to={`/b/${seller.slug}`} className={styles.outline} onClick={onVisit("card")}>
          <FontAwesomeIcon icon={faStore} className={styles.icon} aria-hidden="true" />
          <span className={styles.long}>{t("item.visitStore")}</span>
          <span className={styles.short} aria-hidden="true">{t("item.visitShort")}</span>
        </Link>
        <a href={chatHref} {...external} className={styles.outline} onClick={onChat("card")}>
          <FontAwesomeIcon icon={faCommentDots} className={styles.icon} aria-hidden="true" />
          <span className={styles.long}>{t("item.chatSeller")}</span>
          <span className={styles.short} aria-hidden="true">{t("item.chatShort")}</span>
        </a>
        {/* Calling is a main way to reach the shop (it is a big button on the store page too), so it sits with Visit and Chat. */}
        {seller.phone && (
          <a href={telLink(seller.phone)} className={styles.outline} onClick={onCall}>
            <FontAwesomeIcon icon={faPhone} className={styles.icon} aria-hidden="true" />
            <span>{t("item.call")}</span>
          </a>
        )}
        <More onShare={onShare} onReport={onReport} />
      </div>

      <p className={styles.note}>{t("item.disclaimer")}</p>
    </section>
  );
}
