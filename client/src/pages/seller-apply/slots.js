import { requiredSlots } from "../../shared/validators.js";
import { idTypeOf } from "./idTypes.js";

const BASE_WHY = {
  owner_id_front: "To confirm who owns the business.",
  business_proof: "Shows the business is real. Any one of these is enough.",
  workplace_photo: "Helps customers and our reviewers trust your listing."
};

export function documentCards(cat, values) {
  if (!cat) return [];
  const id = idTypeOf(values.owner?.idType);
  const required = new Set(requiredSlots(cat, { conditionalDocs: values.conditionalDocs ?? {} }));
  const card = (key, label, group, extra = {}) => ({
    key,
    label,
    group,
    why: BASE_WHY[key],
    state: required.has(key) ? "required" : "optional",
    active: true,
    ...extra
  });
  const cards = [
    card("owner_id_front", id.frontLabel, "You"),
    ...(id.hasBack ? [card("owner_id_back", id.backLabel, "You", { why: id.why })] : []),
    card("business_proof", "Proof of your business", "Business", {
      hint: "A registration certificate, trading licence or permit, tax certificate or utility bill in the business name. No papers? Add a clear photo of your shop front, workplace or stock instead."
    }),
    card("workplace_photo", "Photo of your shop or workplace", "Business")
  ];
  for (const d of cat.extraDocs ?? []) {
    const key = `cat_${d.key}`;
    const on = d.rule === "conditional" ? !!values.conditionalDocs?.[d.key] : true;
    cards.push({
      key,
      label: d.label,
      group: cat.name,
      why: d.why,
      state: required.has(key) ? "required" : d.rule,
      active: on,
      conditionKey: d.rule === "conditional" ? d.key : undefined,
      condition: d.condition
    });
  }
  return cards;
}

export const missingSlots = (cards, files) =>
  cards.filter((c) => c.active && c.state === "required" && !files[c.key]?.file);
