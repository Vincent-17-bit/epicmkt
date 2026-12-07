import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGift } from "@fortawesome/free-solid-svg-icons";
import { t } from "../../i18n/index.js";
import { daysLeftOf, useItemSeason, useToday } from "../../api/seasons.js";
import styles from "./Season.module.css";

/** On an item the shop tied to the live season: the season line, and the free gift as a clear panel. Nothing otherwise. */
export default function SeasonDeal({ itemId }) {
  const tie = useItemSeason(itemId);
  useToday();
  if (!tie) return null;
  const days = daysLeftOf(tie.endsOn);
  return (
    <div className={styles.deal} data-season={tie.theme} data-testid="season-deal">
      <p className={styles.dealLine}>
        <span>{tie.name} {t("season.price")}</span>
        <small>{days <= 1 ? t("season.lastDay") : `${t("season.endsIn")} ${days} ${t("season.days")}`}</small>
      </p>
      {tie.giftTitle ? (
        <div className={styles.dealGift}>
          <FontAwesomeIcon icon={faGift} className={styles.dealIcon} aria-hidden="true" />
          <div>
            <p className={styles.dealLabel}>{t("season.free")}</p>
            <p className={styles.dealTitle}>{tie.giftTitle}</p>
            {tie.giftNote ? <p className={styles.dealNote}>{tie.giftNote}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
