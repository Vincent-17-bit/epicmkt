import { useShopCurrency, useViewCurrency } from "../../../lib/priceEntry.js";
import { AVAILABILITY_OPTIONS, convertAmount, BADGE_OPTIONS, ISSUE_OPTIONS, PRICE_TYPE_OPTIONS, VISIBILITY_OPTIONS } from "@epicmkt/shared";
import styles from "./catalog.module.css";

const toggle = (list, key) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

function Group({ legend, children }) {
  return (
    <fieldset className={styles.group}>
      <legend>{legend}</legend>
      {children}
    </fieldset>
  );
}

function Checks({ options, value, onChange, name }) {
  return options.map((o) => (
    <label key={o.key} className={styles.check}>
      <input type="checkbox" checked={value.includes(o.key)} onChange={() => onChange(toggle(value, o.key))} data-testid={`${name}-${o.key}`} />
      <span>{o.label}</span>
    </label>
  ));
}

// The price range is kept (and sent in the address) in the shop's own currency, because that is what the items are stored in. While the seller reads prices in
// the other currency (the header switch), the boxes and sliders show and take that currency and convert at the same rate as everything else on the page.
const places = (code) => (code === "USD" ? 2 : 0);
const round = (n, code) => { const k = 10 ** places(code); return Math.round(n * k) / k; };

export default function FilterPanel({ query, onChange, sections, bounds }) {
  const shop = useShopCurrency();
  const view = useViewCurrency();
  const toView = (n) => (n === null || n === undefined ? null : round(convertAmount(n, shop, view), view));
  const fromView = (n) => (n === null ? null : round(convertAmount(n, view, shop), shop));
  const numberOrNull = (v) => {
    if (v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? fromView(round(n, view)) : null;
  };
  const vb = { min: Math.floor(toView(bounds.min) ?? 0), max: Math.ceil(toView(bounds.max) ?? 0) };
  const lo = toView(query.min ?? bounds.min);
  const hi = toView(query.max ?? bounds.max);
  return (
    <div className={styles.panel}>
      <Group legend="Section">
        <select className={styles.select} value={query.section} onChange={(e) => onChange({ section: e.target.value })} aria-label="Section">
          <option value="">All sections</option>
          {sections.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </Group>
      <Group legend="Price type"><Checks name="ptype" options={PRICE_TYPE_OPTIONS} value={query.ptype} onChange={(v) => onChange({ ptype: v })} /></Group>
      <Group legend="Availability"><Checks name="avail" options={AVAILABILITY_OPTIONS} value={query.avail} onChange={(v) => onChange({ avail: v })} /></Group>
      <Group legend="Visibility"><Checks name="vis" options={VISIBILITY_OPTIONS} value={query.vis} onChange={(v) => onChange({ vis: v })} /></Group>
      <Group legend="Has issues"><Checks name="issues" options={ISSUE_OPTIONS} value={query.issues} onChange={(v) => onChange({ issues: v })} /></Group>
      <Group legend={`Price range (${view})`}>
        <div className={styles.rangeFields}>
          <label>
            <span className={styles.sr}>Minimum price</span>
            <input className={styles.num} type="number" min="0" inputMode="decimal" step={places(view) ? "0.01" : "1"} placeholder="Min" aria-label="Minimum price" value={query.min === null ? "" : toView(query.min)} onChange={(e) => onChange({ min: numberOrNull(e.target.value) })} />
          </label>
          <span aria-hidden="true">to</span>
          <label>
            <span className={styles.sr}>Maximum price</span>
            <input className={styles.num} type="number" min="0" inputMode="decimal" step={places(view) ? "0.01" : "1"} placeholder="Max" aria-label="Maximum price" value={query.max === null ? "" : toView(query.max)} onChange={(e) => onChange({ max: numberOrNull(e.target.value) })} />
          </label>
        </div>
        {vb.max > vb.min && (
          <div className={styles.sliders}>
            <input type="range" min={vb.min} max={vb.max} step="1" value={Math.min(lo, hi)} aria-label="Minimum price slider" onChange={(e) => onChange({ min: fromView(Math.min(Number(e.target.value), hi)) })} />
            <input type="range" min={vb.min} max={vb.max} step="1" value={Math.max(lo, hi)} aria-label="Maximum price slider" onChange={(e) => onChange({ max: fromView(Math.max(Number(e.target.value), lo)) })} />
          </div>
        )}
      </Group>
      <Group legend="More">
        <label className={styles.check}><input type="checkbox" checked={query.sale} onChange={(e) => onChange({ sale: e.target.checked })} /><span>On sale</span></label>
        <label className={styles.check}><input type="checkbox" checked={query.video} onChange={(e) => onChange({ video: e.target.checked })} /><span>Has video</span></label>
        <label className={styles.check}><input type="checkbox" checked={query.variants} onChange={(e) => onChange({ variants: e.target.checked })} /><span>Has variants</span></label>
        <label className={styles.check}><input type="checkbox" checked={query.stock} onChange={(e) => onChange({ stock: e.target.checked })} /><span>With stock count</span></label>
        <label className={styles.stack}>
          <span>Badge</span>
          <select className={styles.select} value={query.badge} onChange={(e) => onChange({ badge: e.target.value })}>
            <option value="">Any badge</option>
            {BADGE_OPTIONS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
          </select>
        </label>
        <label className={styles.stack}>
          <span>Updated</span>
          <select className={styles.select} value={query.updated} onChange={(e) => onChange({ updated: e.target.value })}>
            <option value="">Any time</option>
            <option value="7">In the last 7 days</option>
            <option value="30">In the last 30 days</option>
          </select>
        </label>
      </Group>
    </div>
  );
}
