import PriceSection from "../PriceSection.jsx";
import DeliveryEditor from "../DeliveryEditor.jsx";
import ItemShipping from "../ItemShipping.jsx";
import { SectionCard } from "../parts.jsx";
import { emptyPage } from "../page.js";

export default function PriceStep({ form, patch, errors, focusOn, goTo, type = null }) {
  const page = form.page ?? emptyPage();
  return (
    <>
      <PriceSection form={form} patch={patch} errors={errors} focusOn={focusOn} goTo={goTo} type={type} />
      <SectionCard id="delivery" title="Delivery for this item" why="Buyers decide faster when they know how and when the item reaches them.">
        <DeliveryEditor value={page.delivery} onChange={(delivery) => patch("page", { ...page, delivery })} errors={errors.delivery} />
      </SectionCard>
      <SectionCard id="shipping" title="Overseas shipping for this item" why="Say where this item may not go, so buyers abroad are told before they ask.">
        <ItemShipping />
      </SectionCard>
    </>
  );
}
