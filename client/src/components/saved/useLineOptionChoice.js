import { useMemo, useState } from "react";
import { choiceFromParam, choiceLabel, noMatch, reconcileSelection, variantForChoice } from "@epicmkt/shared";

/**
 * The option choice for one saved line, in the shape the item page's picker reads (the same fields useOptionSelection returns), but kept in
 * the sheet's own state: no link, no history, nothing written anywhere until the buyer taps Update. It starts on the line's option, else the
 * seller's default, else the cheapest in stock. Like the item page it is always whole and consistent: every render reconciles it against the
 * combinations that exist, so a value the seller has since removed can never be left selected, and picking a value keeps the other option
 * types where they still fit. Null for an item with no options.
 */
export function useLineOptionChoice(item, startParam) {
  const axes = item?.options;
  const variants = item?.optionVariants;
  const live = Array.isArray(axes) && axes.length > 0 && Array.isArray(variants) && variants.length > 0;
  const defaultVariantId = item?.defaultVariantId ?? null;
  const [picked, setPicked] = useState(() => ({ raw: live ? choiceFromParam(axes, startParam || null) : null, axisKey: null, n: 0, miss: null }));

  const choice = useMemo(() => (live ? reconcileSelection(axes, variants, picked.raw ?? {}, defaultVariantId) : null), [live, axes, variants, picked.raw, defaultVariantId]);

  return useMemo(() => {
    if (!live) return null;
    const variant = variantForChoice(axes, variants, choice);
    return {
      axes,
      variants,
      choice,
      variant,
      lastAxisKey: picked.axisKey,
      pickCount: picked.n,
      unmatched: picked.miss,
      dismissUnmatched: () => setPicked((p) => ({ ...p, miss: null })),
      label: variant?.label || choiceLabel(axes, choice),
      choose: (next) => setPicked((p) => ({ raw: reconcileSelection(axes, variants, next ?? {}, defaultVariantId), axisKey: null, n: p.n + 1, miss: null })),
      select: (axisKey, valueId) => {
        const asked = { ...choice, [axisKey]: valueId };
        const miss = noMatch(axes, variants, asked);
        setPicked((p) => ({ raw: reconcileSelection(axes, variants, asked, defaultVariantId), axisKey, n: p.n + 1, miss: miss ? { ...miss, wanted: asked } : null }));
      }
    };
  }, [live, axes, variants, choice, defaultVariantId, picked]);
}
