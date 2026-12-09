import { formatKes } from "@epicmkt/shared";
import LazyImage from "../components/LazyImage.jsx";
import OfferChip from "../components/OfferChip.jsx";
import StockTag from "../components/StockTag.jsx";
import styles from "./StoreCard.module.css";

export default function StoreCard({ svc, fresh, preview, act, onOpen, labels, save, anchor, hit, newLabel = "New" }) {
  const cls = [styles.card, fresh && styles.fresh, hit && styles.hit].filter(Boolean).join(" ");
  return (
    <div className={cls} id={anchor} data-save={save ? "" : undefined} data-new={fresh ? "" : undefined}>
      <button type="button" className={styles.button} {...act.button(() => onOpen?.(svc.id))} aria-haspopup="dialog">
        <span className={styles.media}>
          <LazyImage src={svc.imageUrl} ratio="1 / 1" className={styles.img} frameClassName={styles.frame} width={480} />
          {fresh && <span className={styles.newTag}>{newLabel}</span>}
          <OfferChip offer={svc.offer} className={styles.offer} />
          <StockTag item={svc} labels={labels} className={styles.stock} onPicture />
        </span>
        <span className={styles.text}>
          <span className={styles.name}>{svc.name}</span>
          {Number.isFinite(svc.priceKes) && <span className={styles.price}>{formatKes(svc.priceKes)}</span>}
        </span>
      </button>
      {save && !preview && <span className={styles.save}>{save}</span>}
    </div>
  );
}
