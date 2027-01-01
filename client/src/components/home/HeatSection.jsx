import { t } from "../../i18n/index.js";
import SeeMoreButton from "../browse/SeeMoreButton.jsx";
import styles from "./HeatSection.module.css";

export default function HeatSection({ id, count = null, seeAllTo = "/flash", children, as: Tag = "section" }) {
  return (
    <Tag className={styles.panel} aria-labelledby={id}>
      <header className={styles.header}>
        <h2 id={id} className={styles.title}>
          {t("flash.title")}
          {count !== null && <span className={styles.count}>{count} {t("flash.count")}</span>}
        </h2>
        <SeeMoreButton to={seeAllTo} label={t("flash.seeAllLabel")}>
          {t("flash.seeAll")}
        </SeeMoreButton>
      </header>
      {children}
    </Tag>
  );
}
