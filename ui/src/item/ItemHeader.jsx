import { formatMoney, isConverted } from "@epicmkt/shared";
import { itemT } from "./labels.js";
import styles from "./ItemView.module.css";

// The Header slot: brand, title, short description and the price. ItemView keeps the wrapper (the "info" block) around it.
// `marks` is the optional callback that tags parts for the design tool (data-hl); it is not used by the shop.
export default function ItemHeader({ item, shown, t = itemT, Heading = "h2", headingRef, headingId = "item-title", marks }) {
  const mark = (part) => marks?.(part);
  // The unit of what is shown: the chosen combination's own when it has one, else the item's.
  const unit = shown?.unit ?? item.pricing?.unit ?? null;
  // What the shown amounts are in (the shop's currency). The page is shown in the visitor's currency only: in another one the
  // amounts are converted (≈) and the shop's own currency is not written beside them.
  const cur = shown?.currency ?? item.pricing?.currency ?? item.currency;
  const converted = shown ? isConverted(cur) : false;
  return (
    <>
      {item.brand && <p className={styles.brand} data-hl={mark("brand")}>{item.brand}</p>}
      <Heading id={headingId} ref={headingRef} tabIndex={-1} className={styles.title} data-hl={mark("name")}>
        {item.name}
      </Heading>
      {item.shortDescription && <p className={styles.description} data-hl={mark("short")}>{item.shortDescription}</p>}

      {shown && !item.flash && (
        <div className={styles.priceBlock} data-hl={mark("price")}>
          {shown.savings > 0 ? (
            <>
              <p className={styles.salePrice}>
                {formatMoney(shown.salePrice, cur)}
                {unit && <span className={styles.unit}> / {unit}</span>}
                <span className={styles.saleChip}>
                  {t("item.sale")} -{shown.discountPercent}%
                </span>
              </p>
              <p className={styles.was}>
                <s>
                  <span className="sr-only">{t("item.was")} </span>
                  {formatMoney(shown.regularPrice, cur)}
                </s>
                {!converted && (
                  <span>
                    {t("item.save")} {formatMoney(shown.savings, cur)}
                  </span>
                )}
              </p>
            </>
          ) : (
            <p className={styles.price}>
              {formatMoney(shown.regularPrice, cur)}
              {unit && <span className={styles.unit}> / {unit}</span>}
            </p>
          )}
        </div>
      )}
    </>
  );
}
