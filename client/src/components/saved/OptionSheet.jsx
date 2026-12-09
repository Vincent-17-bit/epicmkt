import { useEffect, useId, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { Modal, resizedUrl } from "@epicmkt/ui";
import { choiceToParam, formatMoney } from "@epicmkt/shared";
import OptionsPicker from "../item/OptionsPicker.jsx";
import { savedLine } from "../../lib/lineFor.js";
import { items as itemsApi } from "../../api/index.js";
import { savedList } from "../../lib/savedList.js";
import { showToast } from "../../stores/toast.js";
import { announce } from "../../stores/savedAnnounce.js";
import { t } from "../../i18n/index.js";
import { entryFor } from "./entry.js";
import { fill } from "./model.js";
import { useLineOptionChoice } from "./useLineOptionChoice.js";
import styles from "./OptionSheet.module.css";

// Tapping Update: the line moves to the chosen option (setOption keeps its quantity), and the buyer can take it back. If that option already
// has its own line, that line stays as it is and this one goes (the list's own rule): the toast says so, and Undo puts this line back.
export function applyOption({ line, item, option, param, preview }) {
  const list = savedList();
  const before = line.entry;
  const label = option.label;
  const snap = entryFor({ item, business: item.business, optionParam: param, optionLabel: label, qty: before.qty, unit: preview.unit ?? undefined }).snap;
  const res = list.setOption(before.key, param, label, snap, { auto: false });
  if (!res) return null;
  if (res.merged) {
    showToast(fill("saved.optionMerged", { label }), { action: { label: t("saved.undo"), onClick: () => list.add(before) } });
  } else {
    showToast(fill("saved.optionChanged", { label }), {
      action: { label: t("saved.undo"), onClick: () => list.setOption(res.key, before.optionParam, before.optionLabel, before.snap, { auto: before.auto === true }) }
    });
  }
  announce(fill("saved.optionChanged", { label }));
  return res;
}

// The choices come from the product's own details, fetched when the sheet opens (the same call the product page makes), so what is offered is
// what the seller offers now: a colour removed a minute ago is not listed, and one added is. The copy the list already has is shown at once and
// swapped for the fresh one when it arrives; if the fetch fails the copy stays. The choice is reconciled against whatever is current.
function useCurrentItem(item) {
  const [fresh, setFresh] = useState(null);
  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(() => itemsApi.getDetail(item.id))
      .then((d) => {
        if (live && d && Array.isArray(d.options) && Array.isArray(d.optionVariants)) setFresh(d);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [item.id]);
  return useMemo(() => (fresh ? { ...item, options: fresh.options, optionVariants: fresh.optionVariants, defaultVariantId: fresh.defaultVariantId ?? null } : item), [item, fresh]);
}

function Body({ line, item: saved, onClose, titleId }) {
  const item = useCurrentItem(saved);
  const option = useLineOptionChoice(item, line.entry.optionParam);
  if (!option) return null;
  const param = choiceToParam(option.axes, option.choice);
  // What this combination costs for the quantity in the list, worked out exactly as the line itself is.
  const preview = savedLine({ entry: { ...line.entry, optionParam: param }, item });
  const sellable = preview.status === "ok";
  const unchanged = param === (line.entry.optionParam || "");
  const image = line.image;
  return (
    <div className={styles.body}>
      <div className={styles.head}>
        {image ? <img src={resizedUrl(image, 96)} width={48} height={48} alt="" className={styles.pic} /> : <span className={styles.pic} aria-hidden="true" />}
        <div className={styles.title}>
          <h2 id={titleId} className={styles.name}>{line.name}</h2>
          <p className={styles.now} aria-live="polite" data-testid="option-sheet-price">
            {sellable ? formatMoney(preview.total, item.currency) : t("saved.optionNotSold")}
            {sellable && line.qty > 1 ? <span className={styles.muted}> {fill("saved.optionFor", { n: String(line.qty) })}</span> : null}
          </p>
          <p className={styles.muted} data-testid="option-sheet-label">{option.label}</p>
        </div>
        <button type="button" className={styles.close} aria-label={t("saved.sheetClose")} onClick={onClose}>
          <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.picker}>
        <OptionsPicker item={item} option={option} />
      </div>

      <div className={styles.actions}>
        <button type="button" className={styles.cancel} onClick={onClose}>{t("saved.optionCancel")}</button>
        <button
          type="button"
          className={styles.apply}
          disabled={!sellable || unchanged}
          onClick={() => {
            if (applyOption({ line, item, option, param, preview })) onClose();
          }}
        >
          {t("saved.optionApply")}
        </button>
      </div>
    </div>
  );
}

/**
 * The option sheet for one saved line: the item page's own picker over the line's current option, with the price for the quantity it follows.
 * A bottom sheet on a phone and a centred card from 40rem (Modal's "sheet" variant). The Saved drawer behind it already holds the page still,
 * so this one does not lock the scroll itself: closing it must not let the page behind the drawer move.
 */
export default function OptionSheet({ open, onClose, line, item }) {
  const titleId = useId();
  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} variant="sheet" lockScroll={false} className={styles.sheet}>
      {open && item ? <Body line={line} item={item} onClose={onClose} titleId={titleId} /> : null}
    </Modal>
  );
}
