import { choiceLabel, choiceToParam, isBuyable, payPrice, reconcileSelection, variantForChoice } from "@epicmkt/shared";

/**
 * The option a buyer gets when they save an item with options without choosing one: the same "normal one" the item page starts on
 * (the seller's default, else the cheapest in stock), worked out from the item's detail ({ options, optionVariants, defaultVariantId }).
 *
 * -> { optionParam, optionLabel, unit } | null
 *    optionParam  the text the item page's ?v= link uses ("grey.256"), which is what a saved line stores
 *    unit         what one of it costs now (the sale price when there is one), or undefined when the variant has no price
 *    null         the item has no options, or nothing is on sale to default to: the item is then saved without an option, as before
 */
export function defaultOptionFor(item) {
  const axes = item?.options;
  const variants = item?.optionVariants;
  if (!Array.isArray(axes) || axes.length === 0 || !Array.isArray(variants) || variants.length === 0) return null;
  const choice = reconcileSelection(axes, variants, {}, item.defaultVariantId ?? null);
  const variant = variantForChoice(axes, variants, choice);
  if (!variant || !isBuyable(variant)) return null;
  const optionParam = choiceToParam(axes, choice);
  if (!optionParam) return null;
  const price = payPrice(variant);
  return { optionParam, optionLabel: variant.label || choiceLabel(axes, choice), unit: Number.isFinite(price) ? price : undefined };
}
