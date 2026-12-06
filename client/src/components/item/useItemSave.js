import { useEffect, useRef } from "react";
import { choiceToParam } from "@epicmkt/shared";
import { savedList, lineKey } from "../../lib/savedList.js";
import { useIsSaved } from "../../stores/saved.js";
import { showToast } from "../../stores/toast.js";
import { announce } from "../../stores/savedAnnounce.js";
import { t } from "../../i18n/index.js";
import { entryFor } from "../saved/entry.js";
import { useSaveActions, wishlistToast } from "../saved/useSave.js";
import { fill } from "../saved/text.js";
import { requestSavedOpen } from "../../stores/savedUi.js";

/**
 * Save on the item page: the item exactly as the buyer chose it (option and quantity). Not shown in the seller's preview.
 *   - Options not finished: saved without an option; the toast says to choose them any time in the list.
 *   - A line without an option (or one the list picked for the buyer) already exists and an option is now chosen: that line is converted (setOption), not doubled.
 *   - A line saved from a card as the item's normal one follows a later pick on this page (see the effect below).
 *   - Tapping again removes it, with Undo.
 */
export function useItemSave(ctx) {
  const { item, option, qty, business, preview, line } = ctx;
  const hasOptions = Array.isArray(item?.options) && item.options.length > 0;
  const finished = !hasOptions || Boolean(option?.variant && !option.unmatched);
  const param = hasOptions && finished ? choiceToParam(option.axes, option.choice) : "";
  const optionLabel = hasOptions && finished ? option.label || "" : "";
  const saved = useIsSaved(item?.id, param);
  const { save, removeLines } = useSaveActions();
  const open = requestSavedOpen;

  // A line saved from a card as the item's normal one (`auto`) follows the buyer's deliberate pick here, so the list shows what they settled
  // on. Only a pick counts (not the page opening on a default or a ?v= link): the list changes only when the buyer does something. A
  // combination that already has its own line, or a line the buyer chose themselves, is left alone.
  const picks = option?.pickCount ?? 0;
  const lastPicks = useRef(picks);
  useEffect(() => {
    const picked = picks !== lastPicks.current;
    lastPicks.current = picks;
    if (!picked || preview || !item?.id || !hasOptions || !finished || !param) return;
    const list = savedList();
    if (list.has(item.id, param)) return;
    const follow = list.list().find((e) => e.itemId === item.id && e.auto);
    if (!follow) return;
    list.setOption(follow.key, param, optionLabel, entryFor({ item, business, optionParam: param, optionLabel, qty: follow.qty, unit: line?.unit ?? undefined }).snap, { auto: true });
  }, [picks, param, optionLabel, item, business, line?.unit, preview, hasOptions, finished]);

  if (preview || !item?.id) return null;

  const toggle = () => {
    const key = lineKey(item.id, param);
    if (saved) {
      removeLines([key]);
      return;
    }
    const list = savedList();
    // A line the buyer never chose an option for (none yet, or the item's default worked out for them) becomes the one they are saving now.
    const bare = param ? (list.get(lineKey(item.id, "")) ?? list.list().find((e) => e.itemId === item.id && e.auto) ?? null) : null;
    const args = { item, business, optionParam: param, optionLabel, qty, unit: line?.unit ?? undefined };
    if (bare) {
      const moved = list.setOption(bare.key, param, optionLabel, entryFor(args).snap, { auto: false });
      if (moved) {
        list.setQty(moved.key, qty);
        announce(fill("saved.liveSavedMany", { n: String(list.count()) }));
        showToast(t("saved.toastWishlist"), wishlistToast(moved, open));
        return;
      }
    }
    save(args, { chooseLater: hasOptions && !finished, entry: entryFor(args) });
  };
  return { saved, toggle, label: fill(saved ? "saved.removeItem" : "saved.saveItem", { name: item.name }) };
}
