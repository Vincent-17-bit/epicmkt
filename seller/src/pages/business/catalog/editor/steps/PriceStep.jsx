import PriceSection from "../PriceSection.jsx";
import DeliveryEditor from "../DeliveryEditor.jsx";
import { SectionCard } from "../parts.jsx";
import { emptyPage } from "../page.js";
import ItemShipping from "../ItemShipping.jsx";

export default function PriceStep({ form, patch, errors, focusOn, goTo, type = null, shipping = null }) {
  const page = form.page ?? emptyPage();
  return (
    <>
      <PriceSection form={form} patch={patch} errors={errors} focusOn={focusOn} goTo={goTo} type={type} />
      <SectionCard id="delivery" title="Delivery for this item" why="Buyers decide faster when they know how and when the item reaches them.">
        <DeliveryEditor value={page.delivery} onChange={(delivery) => patch("page", { ...page, delivery })} errors={errors.delivery} />
      </SectionCard>
      {shipping && (
        <SectionCard id="shipping" title="Where this item can go" why="Some goods are not allowed in other countries. Buyers there are told on the item page.">
          <ItemShipping value={shipping.value} onChange={shipping.onChange} shop={shipping.shop} />
        </SectionCard>
      )}
    </>
  );
}
