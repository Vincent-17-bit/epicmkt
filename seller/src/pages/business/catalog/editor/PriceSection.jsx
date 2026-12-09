import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CURRENCIES, ITEM_PRICE_TYPES, SUPPORTED_CURRENCIES, STATUS_CHOICES, canConvert, estimate, formatStored, getShopCurrency, parseTyped, readRates } from "@epicmkt/shared";
import * as api from "../../../../api/index.js";
import { PRICED, priceSummary, stockStatusOf } from "./model.js";
import { faLayerGroup } from "@fortawesome/free-solid-svg-icons";
import { LIMITS } from "./model.js";
import { CheckRow, Field, RowList, SectionCard } from "./parts.jsx";
import TiersEditor from "./TiersEditor.jsx";
import styles from "./editor.module.css";

const TYPE_LABELS = { fixed: "Fixed price", from: "Starting from", range: "Price range", free: "Free", contact: "Contact for price" };
// The examples use the shop's own money, so a dollar shop reads dollar examples.
const typeHelp = (cur) => (cur === "KES" ? {
  fixed: "One price for this item. Example: White bread 400 g, KES 65.",
  from: "Shows \"From\" before the price, like From KES 60. Use it when the price depends on the option or quantity picked: bread from KES 60 (400 g) up to KES 150 (900 g).",
  range: "Shows a lowest and a highest price, like KES 1,500 to KES 2,500. Example: braids priced by length.",
} : {
  fixed: `One price for this item. Example: Coffee beans 340 g, ${cur} 18.99.`,
  from: `Shows "From" before the price, like From ${cur} 5. Use it when the price depends on what the buyer picks: a print from ${cur} 5 (A5) up to ${cur} 40 (A2).`,
  range: `Shows a lowest and a highest price, like ${cur} 15 to ${cur} 25. Example: a repair priced by the work needed.`,
});
const TYPE_HELP_COMMON = {
  free: "Shows \"Free\". There is no price to enter. Example: a free consultation.",
  contact: "Shows \"Contact for price\". Customers message you to ask. Example: custom furniture you quote for.",
};

// What a buyer browsing in the OTHER currency will see for this price: the same estimate their screen shows (shared/src/money/estimate.js). Nothing
// when the rates are missing or too old: a number that might be wrong is worse than none.
function BuyerPriceHint({ stored, cur }) {
  const rates = useQuery({ queryKey: ["currency-rates"], queryFn: async () => readRates(await api.getCurrencyRates()), staleTime: 5 * 60_000, retry: false });
  const other = SUPPORTED_CURRENCIES.find((c) => c !== cur);
  if (!stored || !other || !rates.data || !canConvert(rates.data, cur, other)) return null;
  const e = estimate(stored, cur, other, rates.data);
  if (!e) return null;
  const text = formatStored(e.stored, other, { decimals: Number.isInteger(e.major) ? 0 : undefined });
  return (
    <p className={styles.hint} data-testid="buyer-price-hint">
      Buyers who browse in {CURRENCIES[other].name}s ({other}) will see about <strong>≈ {text}</strong>. They still pay you in {cur}, at the price you set.
    </p>
  );
}
const COUNTED_TEXT = { available: "Available", limited_stock: "Low stock, customers see a Low stock tag", out_of_stock: "Out of stock, customers cannot see it" };

const newOptionId = () => `v${Math.random().toString(36).slice(2, 10)}`;
const OPTION_TYPES = ["fixed", "from"];

export default function PriceSection({ form, patch, errors, focusOn, goTo = null, type = null }) {
  const measure = type?.measure ?? null;
  const legacyUnit = measure && form.unit.trim() && form.unit.trim() !== measure.unit ? form.unit.trim() : null;
  const cur = getShopCurrency();
  const kes = cur === "KES";
  const TYPE_HELP = { ...typeHelp(cur), ...TYPE_HELP_COMMON };
  const priced = PRICED.includes(form.priceType);
  const range = form.priceType === "range";
  const hasSale = form.salePrice !== "" || Boolean(errors.salePrice);
  const [saleOpen, setSaleOpen] = useState(false);
  const showSale = priced && (saleOpen || hasSale);
  const resulting = form.trackStock ? stockStatusOf(form) : null;
  const countOk = /^\d{1,6}$/.test(String(form.stockCount).trim()) && /^\d{1,4}$/.test(String(form.lowStockThreshold).trim());
  const on = (k) => (e) => patch(k, e.target.value);

  return (
    <SectionCard id="price" title="Price and stock" required why="Clear prices get more messages. Stock tells customers what they can actually buy today.">
      <Field name="priceType" as="select" label="Price type" area="price" value={form.priceType} error={errors.priceType} onChange={on("priceType")} hint={TYPE_HELP[form.priceType]}>
        {ITEM_PRICE_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
      </Field>

      {priced && (
        <div className={styles.pair}>
          <Field name="price" label={range ? `Lowest price (${cur})` : `Price (${cur})`} area="price" inputMode="decimal" enterKeyHint="next" autoComplete="off" value={form.price} error={errors.price} onChange={on("price")} />
          {range && <Field name="priceMax" label={`Highest price (${cur})`} area="price" inputMode="decimal" enterKeyHint="next" autoComplete="off" value={form.priceMax} error={errors.priceMax} onChange={on("priceMax")} />}
          {showSale && (
            <div className={styles.saleBox}>
              <Field name="salePrice" label={`Sale price (${cur}, optional)`} area="price" inputMode="decimal" enterKeyHint="next" autoComplete="off" value={form.salePrice} error={errors.salePrice} onChange={on("salePrice")}
                hint="Must be below the regular price. Customers see the old price crossed out." />
              <button type="button" className={styles.linkBtn} onClick={() => { patch("salePrice", ""); setSaleOpen(false); }}>Remove sale price</button>
            </div>
          )}
        </div>
      )}
      {priced && <BuyerPriceHint stored={parseTyped(form.price).value} cur={cur} />}
      {!kes ? (
        <p className={styles.pointer} data-testid="not-yet-for-currency">
          <span><strong>Options, quantity prices and made-to-measure pricing are not available for shops that price in {cur} yet.</strong> They are built for whole-shilling prices and will come to {cur} shops next. Prices on this page work fully, including a sale price and a simple price list.</span>
        </p>
      ) : (form.options?.axes?.length ?? 0) > 0 ? (
        <p className={styles.pointer} data-area="variants">
          <span>Each choice has its own price in <strong>Options</strong> ({form.options.axes.map((a) => a.label || "option").join(" × ")}). The price above is what shows before a buyer picks.</span>
          {goTo && <button type="button" className={styles.pointerBtn} onClick={() => goTo("options")}>Edit option prices</button>}
        </p>
      ) : (
        <p className={styles.pointer}>
          <span><strong>Different prices for different brands, weights, sizes or colours?</strong> Use Options: for example Festive 400 g KES 65 and Supa Loaf 400 g KES 60. Each combination gets its own price, stock and photo.</span>
          {goTo && <button type="button" className={styles.pointerBtn} onClick={() => goTo("options")}>Set prices in Options</button>}
        </p>
      )}
      {OPTION_TYPES.includes(form.priceType) && !((form.options?.axes?.length ?? 0) > 0 && (form.variants ?? []).length === 0) && (
        <div className={styles.subBlock} data-area="variants">
          <h3 className={styles.subTitle}>Simple price list (optional)</h3>
          <p className={styles.hint}>A short list of one choice each with its own price, like Small and Large. Customers pick one. For more than one kind of choice (brand and weight), use Options instead. Leave a stock number empty if you do not count that choice; at 0 it is hidden from customers.</p>
          <RowList
            noun={{ key: "var", label: "Option", name: "option" }} rows={form.variants ?? []} max={LIMITS.variants.rows} onChange={(v) => patch("variants", v)} focusOn={focusOn}
            blank={() => ({ id: newOptionId(), label: "", price: "", stock: "" })} focusFirst={(i) => `var-${i}-label`} addLabel="Add an option" addKey="add-variant" icon={faLayerGroup}
            empty={{ title: "No options yet", body: "Add up to 10, for example Small, Medium and Large." }}
            error={errors.variantsCount} errorKey="variantsCount"
            renderRow={(v, i, edit) => (
              <>
                <Field name={`var-${i}-label`} label={`Option ${i + 1} name`} area="variants" max={LIMITS.variants.label} value={v.label} error={errors.variants?.[i]?.label} onChange={(e) => edit((r) => ({ ...r, label: e.target.value }))} autoComplete="off" />
                <Field name={`var-${i}-price`} label={`Option ${i + 1} price (${cur})`} area="variants" inputMode="decimal" autoComplete="off" value={v.price} error={errors.variants?.[i]?.price} onChange={(e) => edit((r) => ({ ...r, price: e.target.value }))} />
                <Field name={`var-${i}-stock`} label={`Option ${i + 1} in stock (optional)`} area="variants" inputMode="numeric" pattern="[0-9]*" maxLength={6} autoComplete="off" value={v.stock} error={errors.variants?.[i]?.stock} onChange={(e) => edit((r) => ({ ...r, stock: e.target.value }))} />
              </>
            )}
          />
        </div>
      )}
      {form.priceType === "from" && kes && (
        <TiersEditor state={form.tiers ?? null} onChange={(next) => patch("tiers", next)} unit={measure?.unit || form.unit || "item"} serverError={typeof errors.tiers === "string" ? errors.tiers : ""} />
      )}
      {priced && !showSale && (
        <button type="button" className={styles.btnGhost} aria-expanded="false" onClick={() => setSaleOpen(true)}>Add a sale price</button>
      )}

      {form.priceType !== "contact" && measure && (
        <>
          <Field name="unit" label="Unit" area="price" readOnly value={`per ${measure.unit}`} onChange={() => {}} autoComplete="off"
            hint={legacyUnit ? `Customers see “${legacyUnit}” until you save this item, then it becomes per ${measure.unit}. The unit comes from the product type.` : "The unit comes from the product type, so every item is sold the same way."} />
          <div className={styles.pair}>
            <Field name="measureMin" label={`Smallest amount (${measure.unit}, optional)`} area="price" inputMode="decimal" enterKeyHint="next" autoComplete="off" placeholder={String(measure.min)} value={form.measureMin} error={errors.measureMin} onChange={on("measureMin")}
              hint={`Customers can buy from ${measure.min} ${measure.unit} in steps of ${measure.step} ${measure.unit}. Set a higher smallest amount for this item only.`} />
            <Field name="measureStep" label={`Step (${measure.unit}, optional)`} area="price" inputMode="decimal" enterKeyHint="next" autoComplete="off" placeholder={String(measure.step)} value={form.measureStep} error={errors.measureStep} onChange={on("measureStep")}
              hint={`A whole number of ${measure.step} ${measure.unit}, such as ${measure.step * 2}.`} />
          </div>
        </>
      )}
      {form.priceType !== "contact" && !measure && (
        <Field name="unit" label="Unit (optional, such as per cut)" area="price" max={30} value={form.unit} error={errors.unit} onChange={on("unit")} autoComplete="off"
          hint={`Shown after the price, like ${kes ? "KES 500" : `${cur} 5`} per cut.`} />
      )}

      <fieldset className={styles.stockBox}>
        <legend className={styles.label}>Stock</legend>
        <CheckRow checked={form.trackStock} onChange={(e) => patch("trackStock", e.target.checked)} data-focus="trackStock">Count my stock</CheckRow>
        <p className={styles.hint}>
          {form.trackStock
            ? "Type how many you have. The item hides itself when you reach 0 and shows a Low stock tag when it is running low."
            : "Optional. Turn this on if you sell things you can count, like cakes or bottles. Services can skip it."}
        </p>
        {!form.trackStock && (
          <>
            <Field name="availability" as="select" label="Availability" area="stock" value={form.availability} error={errors.availability} onChange={on("availability")}>
              {STATUS_CHOICES.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </Field>
            {form.availability === "out_of_stock" && <p className={styles.hint}>Customers cannot see out of stock items. You can list it again any time with Back in stock.</p>}
          </>
        )}
        {form.trackStock && (
          <>
            <div className={styles.pair}>
              <Field name="stockCount" label="How many do you have now?" area="stock" inputMode="numeric" pattern="[0-9]*" enterKeyHint="next" autoComplete="off" maxLength={6} value={form.stockCount} error={errors.stockCount} onChange={on("stockCount")} />
              <Field name="lowStockThreshold" label="Tell customers it is low when this many or fewer are left" area="stock" inputMode="numeric" pattern="[0-9]*" enterKeyHint="done" autoComplete="off" maxLength={4} value={form.lowStockThreshold} error={errors.lowStockThreshold} onChange={on("lowStockThreshold")} />
            </div>
            <CheckRow checked={form.showStockCount} onChange={(e) => patch("showStockCount", e.target.checked)}>When it is running low, show customers how many are left (for example Only 3 left)</CheckRow>
            {countOk && resulting && <p className={styles.hint} data-testid="stock-result">Right now: {COUNTED_TEXT[resulting]}.</p>}
          </>
        )}
      </fieldset>

      <p className={styles.summary} data-testid="price-summary" data-area="price">{priceSummary(form)}</p>
    </SectionCard>
  );
}
