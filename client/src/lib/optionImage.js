import { choiceFromParam, focusMediaId, variantForChoice } from "@epicmkt/shared";

export function optionImageUrl(item, optionParam) {
  if (!optionParam || !Array.isArray(item?.options) || item.options.length === 0) return null;
  try {
    const choice = choiceFromParam(item.options, optionParam);
    const variant = variantForChoice(item.options, Array.isArray(item.optionVariants) ? item.optionVariants : [], choice);
    const id = focusMediaId({ axes: item.options, variant, choice });
    if (!id) return null;
    const photo = (item.images ?? []).find((p) => p?.id === id) ?? (item.media ?? []).find((m) => m?.id === id && m.kind !== "video");
    return typeof photo?.url === "string" && photo.url ? photo.url : null;
  } catch {
    return null;
  }
}
