import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faMagnifyingGlass, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { LazyImage, Skeleton, resizedUrl } from "@epicmkt/ui";
import { formatKes } from "@epicmkt/shared";
import QuantityStepper from "../QuantityStepper.jsx";
import { savedList } from "../../lib/savedList.js";
import { t } from "../../i18n/index.js";
import { fill } from "./model.js";
import { useSaveActions } from "./useSave.js";
import OptionSheet from "./OptionSheet.jsx";
import styles from "./SavedLine.module.css";

// One saved line: a compact two-row card. Picture spans both rows; row 1 is the name, the line total and the delete button; row 2 is the option
// (or one status chip) and the compact stepper. The name is the link and stretches over the card (as on a product card), so the stepper and the
// delete button sit above it and never open the item. Never a unit price, never a sum.
export default function SavedLine({ line, loading, goTo }) {
  const { removeLines } = useSaveActions();
  const setQty = useCallback((qty) => savedList().setQty(line.key, qty), [line.key]);
  const [choosing, setChoosing] = useState(false);
  const gone = line.status === "unavailable";
  const tag = line.chip;
  const go = (e, to) => {
    e.preventDefault();
    goTo(to);
  };
  const similar = `/products?q=${encodeURIComponent(line.name)}`;
  const name = line.link && line.href ? (
    <Link to={line.href} className={styles.nameLink} onClick={(e) => go(e, line.href)}>
      {line.name}
    </Link>
  ) : (
    line.name
  );

  return (
    <li className={styles.line} data-status={line.status} data-testid="saved-line">
      <span className={styles.pic} data-dim={gone ? "true" : undefined}>
        {line.image ? (
          <img src={resizedUrl(line.image, 96)} width={48} height={48} loading="lazy" decoding="async" alt="" className={styles.img} />
        ) : (
          <LazyImage fill src={null} className={styles.img} />
        )}
      </span>

      <span className={styles.name} data-dim={gone ? "true" : undefined}>
        {name}
      </span>

      <span className={styles.end}>
        {loading && !gone ? (
          <Skeleton width="3.5rem" height="0.9rem" />
        ) : line.total !== null ? (
          <span className={styles.price}>{formatKes(line.total)}</span>
        ) : null}
        <button type="button" className={styles.trash} aria-label={fill("saved.removeItem", { name: line.name })} title={t("saved.remove")} onClick={() => removeLines([line.key])}>
          <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
        </button>
      </span>

      <span className={styles.sub}>
        {tag ? (
          <span className={styles.chip} data-tone={tag.tone}>
            {tag.text}
          </span>
        ) : line.picker && line.optionLabel ? (
          <OptionButton line={line} onOpen={() => setChoosing(true)}>{line.optionLabel}</OptionButton>
        ) : line.note ? (
          line.picker && line.status === "choose_options" ? (
            <OptionButton line={line} onOpen={() => setChoosing(true)} hint>{line.note}</OptionButton>
          ) : (
            <span className={line.status === "choose_options" ? styles.hint : styles.muted}>{line.note}</span>
          )
        ) : line.optionLabel ? (
          <span className={styles.muted}>{line.optionLabel}</span>
        ) : null}
        {gone && line.was && <span className={styles.was}>{fill("saved.wasPrice", { price: line.was })}</span>}
        {gone && (
          <a href={similar} className={styles.similar} onClick={(e) => go(e, similar)}>
            <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
            <span>{t("saved.findSimilar")}</span>
          </a>
        )}
        {line.status === "option_gone" && line.picker && (
          <button type="button" className={styles.action} onClick={() => setChoosing(true)}>
            {t("saved.chooseAnother")}
          </button>
        )}
        {line.status === "option_gone" && !line.picker && line.href && (
          <a href={line.href} className={styles.action} onClick={(e) => go(e, line.href)}>
            {t("saved.chooseAnother")}
          </a>
        )}
      </span>

      <span className={styles.qty}>
        {line.service && !line.rules && !gone ? (
          <span className={styles.muted}>{t("saved.service")}</span>
        ) : line.rules ? (
          <QuantityStepper mode={line.mode} rules={line.rules} value={line.qty} onChange={setQty} size="sm" hints={false} label={fill("saved.qtyOf", { name: line.name })} />
        ) : null}
      </span>

      {line.picker && <OptionSheet open={choosing} onClose={() => setChoosing(false)} line={line} item={line.picker} />}
    </li>
  );
}

// The option shown on a line, as a button that opens the option sheet: the text is the option (or "choose options"), with a caret.
function OptionButton({ line, onOpen, hint = false, children }) {
  return (
    <button type="button" className={hint ? styles.optionHint : styles.option} onClick={onOpen} aria-haspopup="dialog" aria-label={`${fill("saved.changeOption", { name: line.name })}: ${children}`}>
      <span>{children}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" className={styles.caret} />
    </button>
  );
}
