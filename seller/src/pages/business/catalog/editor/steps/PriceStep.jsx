import PriceSection from "../PriceSection.jsx";
import DeliveryEditor from "../DeliveryEditor.jsx";
import { SectionCard } from "../parts.jsx";
import { emptyPage } from "../page.js";
import ItemShipping from "../ItemShipping.jsx";
import ItemSeason from "../ItemSeason.jsx";

export default function PriceStep({ form, patch, errors, focusOn, goTo, type = null, shipping = null, season = null }) {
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
      {season?.live ? (
        <SectionCard id="season" title="Seasons" why="Free for every shop. Add this item to the running season and, if you like, a free gift. Skip it and nothing changes.">
          <ItemSeason season={season.live} value={season.value} onChange={season.onChange} />
        </SectionCard>
      ) : season?.state === "loading" ? (
        <SectionCard id="season" title="Seasons" why="Free for every shop.">
          <p data-area="season-loading" role="status">Checking for a running season…</p>
        </SectionCard>
      ) : season?.state === "failed" ? (
        <SectionCard id="season" title="Seasons" why="Free for every shop.">
          <p data-area="season-failed" role="alert">We could not check for a running season. Your item is not affected.{" "}<button type="button" onClick={season.retry}>Try again</button></p>
        </SectionCard>
      ) : season ? (
        <SectionCard id="season" title="Seasons" why="Free for every shop.">
          <p data-area="season-none">No season is running or scheduled right now, so there is nothing to set. When EpicMKT starts one (Christmas, Black Friday, Easter or Ramadhan), this card shows here and you can add the item and a free gift. Nothing about your shop changes until then.</p>
        </SectionCard>
      ) : null}
    </>
  );
}
