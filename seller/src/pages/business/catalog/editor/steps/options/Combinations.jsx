import { useId } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlus, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { OPTION_LIMITS, SPEC_GROUPS, TIER_LIMITS, liveRows, priceWarnings, rowKeyOf, setDefault, setRow, setSold, summarize, summaryText } from "@epicmkt/shared";
import { useMoney } from "../../../../../../lib/money.js";
import PriceInput from "../../../../../../components/PriceInput.jsx";
import PriceTools from "./PriceTools.jsx";
import ed from "../../editor.module.css";
import s from "./options.module.css";

const labelOf = (options, choice) => options.axes.map((a) => a.values.find((v) => v.id === choice[a.key])?.label).filter(Boolean).join(" / ");

// The tiles: what the seller is putting on sale, at a glance. One sentence for screen readers, announced politely when it changes.
export function SummaryTiles({ options, itemPrice }) {
  const { fmt } = useMoney();
  const formatKes = (n) => fmt(n, { decimals: 0 });
  const sum = summarize(options, itemPrice);
  return (
    <div role="status" aria-live="polite">
      <span className={ed.sr}>{summaryText(sum, formatKes)}</span>
      <div className={s.stats} aria-hidden="true">
        <div className={s.stat}><span className={s.statNum}>{sum.combos}</span><span className={s.statLabel}>on sale</span></div>
        <div className={s.stat} data-tone={sum.inStock < sum.combos ? "warn" : undefined}><span className={s.statNum}>{sum.inStock}</span><span className={s.statLabel}>in stock</span></div>
        <div className={s.stat}><span className={s.statNum}>{sum.from === null ? "None" : formatKes(sum.from)}</span><span className={s.statLabel}>lowest price</span></div>
      </div>
    </div>
  );
}

// One row per combination. This list is the single source of truth: prices, stock, "Not sold" and the default all live here.
export default function Combinations({ options, set, errors = {}, announce, itemPrice, itemUnit = "", hidePrice = false, tiersAllowed = false }) {
  const { entry, fmt } = useMoney();
  const formatKes = (n) => fmt(n, { decimals: 0 });
  const uid = useId();
  const rows = liveRows(options);
  if (rows.length === 0) return null;
  const sum = summarize(options, itemPrice);
  const warn = priceWarnings(options, itemUnit);
  return (
    <section className={s.stack} aria-labelledby={`${uid}-h`}>
      <div className={s.comboHead}>
        <h3 id={`${uid}-h`} className={s.comboTitle}>Prices and stock</h3>
        <p className={s.hint}>{sum.notSold > 0 ? `${sum.notSold} not sold` : "Every combination is on sale"}</p>
      </div>
      <p className={s.hint}>
        {hidePrice ? "Prices are set above. " : `Leave a price empty to use the item price${itemPrice ? ` (${fmt(itemPrice)})` : ""}. `}Leave stock empty if you do not count it; at 0 the combination shows as sold out.
      </p>
      {!hidePrice && <PriceTools options={options} set={set} announce={announce} />}
      {errors.rows && <p className={ed.error} data-focus="opt-rows" tabIndex={-1}>{errors.rows}</p>}
      <ul className={s.combos}>
        {rows.map((r) => {
          const key = rowKeyOf(options, r.choice);
          const name = labelOf(options, r.choice);
          const err = (f) => errors[`row:${key}:${f}`];
          const cell = (f, label, props = {}, wide = false) => (
            <label className={wide ? `${s.cell} ${s.cellWide}` : s.cell}>
              <span aria-hidden="true">{label}</span>
              {f === "price" || f === "salePrice" ? <PriceInput data-focus={`opt-row:${key}:${f}`} aria-label={`${name} ${label.toLowerCase()}`} value={r[f]} disabled={!r.sold} autoComplete="off" aria-invalid={err(f) ? "true" : undefined} onValue={(text) => set(setRow(options, key, { [f]: text }))} {...props} /> : <input data-focus={`opt-row:${key}:${f}`} aria-label={`${name} ${label.toLowerCase()}`} value={r[f]} disabled={!r.sold} autoComplete="off" aria-invalid={err(f) ? "true" : undefined} onChange={(e) => set(setRow(options, key, { [f]: e.target.value }))} {...props} />}
              {err(f) && <span className={s.cellError} role="alert">{err(f)}</span>}
            </label>
          );
          return (
            <li key={key} className={s.combo} data-sold={r.sold ? "true" : "false"}>
              <div className={s.comboTop}>
                <p className={s.comboName}>{name}{options.defaultKey === key && <span className={`${s.tag} ${s.tagDefault}`}>Shown first</span>}{!r.sold && <span className={s.tag}>Not sold</span>}</p>
              </div>
              <div className={s.cells}>
                {!hidePrice && cell("price", "Price", { inputMode: "decimal", placeholder: itemPrice ? String(itemPrice) : "" })}
                {cell("salePrice", "Sale price", { inputMode: "decimal" })}
                {cell("stock", "Stock", { inputMode: "numeric", maxLength: 6 })}
                {cell("unit", "Unit (optional)", { maxLength: 30, placeholder: itemUnit ? `${itemUnit} (the item's unit)` : "such as per pack of 40" }, true)}
                {!hidePrice && warn[key] && !err("price") && <span className={s.cellWarn} role="note">{warn[key]}</span>}
                {err("specs") && <span className={s.cellError} role="alert">{err("specs")}</span>}
              </div>
              {r.sold && !options.axes.some((a) => a.dependsOn) && (
                <details className={s.diff} open={(r.specs ?? []).length > 0 || undefined}>
                  <summary>Details that differ{(r.specs ?? []).length > 0 ? ` (${r.specs.length})` : ""}<span className={ed.sr}>: {name}</span></summary>
                  <p className={s.hint}>Buyers see these rows change when they pick {name}.</p>
                  {(r.specs ?? []).length > 0 && (
                    <ul className={s.specRows}>
                      {r.specs.map((sp, i) => {
                        const edit = (patch) => set(setRow(options, key, { specs: r.specs.map((x, n) => (n === i ? { ...x, ...patch } : x)) }));
                        return (
                          <li key={i} className={s.specRow}>
                            <div className={ed.field}><label className={ed.label} htmlFor={`${uid}-${key}-l${i}`}>Detail name</label><input id={`${uid}-${key}-l${i}`} className={ed.input} value={sp.label} maxLength={60} autoComplete="off" onChange={(e) => edit({ label: e.target.value })} /></div>
                            <div className={ed.field}><label className={ed.label} htmlFor={`${uid}-${key}-v${i}`}>Value for {name}</label><input id={`${uid}-${key}-v${i}`} className={ed.input} value={sp.value} maxLength={200} autoComplete="off" onChange={(e) => edit({ value: e.target.value })} /></div>
                            <button type="button" className={s.chipBtn} style={{ inlineSize: "var(--tap)", blockSize: "var(--tap)" }} aria-label={`Remove detail ${sp.label || i + 1} for ${name}`} onClick={() => set(setRow(options, key, { specs: r.specs.filter((_, n) => n !== i) }))}><FontAwesomeIcon icon={faTrashCan} aria-hidden="true" /></button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <button type="button" className={s.pill} disabled={(r.specs ?? []).length >= OPTION_LIMITS.specs} onClick={() => set(setRow(options, key, { specs: [...(r.specs ?? []), { group: SPEC_GROUPS[0], label: "", value: "" }] }))}>
                    <FontAwesomeIcon icon={faPlus} aria-hidden="true" />Add a detail for {name}
                  </button>
                </details>
              )}
              {r.sold && tiersAllowed && (
                <details className={s.diff} open={(r.tiers ?? []).length > 0 || undefined} data-area="row-tiers">
                  <summary>Own quantity prices{(r.tiers ?? []).length > 0 ? ` (${r.tiers.length})` : ""}<span className={ed.sr}>: {name}</span></summary>
                  <p className={s.hint}>{(r.tiers ?? []).length > 0 ? `${name} has its own table. ` : `${name} uses the item's quantity prices. `}Add rows to give it different ones.</p>
                  {(r.tiers ?? []).length > 0 && (
                    <ul className={s.specRows}>
                      {r.tiers.map((t, i) => {
                        const edit = (patch) => set(setRow(options, key, { tiers: r.tiers.map((x, n) => (n === i ? { ...x, ...patch } : x)) }));
                        return (
                          <li key={i} className={s.specRow}>
                            <div className={ed.field}><label className={ed.label} htmlFor={`${uid}-${key}-tf${i}`}>From quantity</label><input id={`${uid}-${key}-tf${i}`} className={ed.input} inputMode="numeric" value={t.from} maxLength={7} autoComplete="off" aria-label={`${name} tier ${i + 1} from quantity`} onChange={(e) => edit({ from: e.target.value })} /></div>
                            <div className={ed.field}><label className={ed.label} htmlFor={`${uid}-${key}-tp${i}`}>Price each ({entry})</label><PriceInput id={`${uid}-${key}-tp${i}`} className={ed.input} value={t.price} maxLength={10} autoComplete="off" aria-label={`${name} tier ${i + 1} price each`} onValue={(text) => edit({ price: text })} /></div>
                            <button type="button" className={s.chipBtn} style={{ inlineSize: "var(--tap)", blockSize: "var(--tap)" }} aria-label={`Remove quantity price ${i + 1} for ${name}`} onClick={() => set(setRow(options, key, { tiers: r.tiers.filter((_, n) => n !== i) }))}><FontAwesomeIcon icon={faTrashCan} aria-hidden="true" /></button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {err("tiers") && <span className={s.cellError} role="alert">{err("tiers")}</span>}
                  <div className={s.cells}>
                    <button type="button" className={s.pill} disabled={(r.tiers ?? []).length >= TIER_LIMITS.tiers} onClick={() => set(setRow(options, key, { tiers: [...(r.tiers ?? []), { from: (r.tiers ?? []).length === 0 ? "1" : "", price: "" }] }))}>
                      <FontAwesomeIcon icon={faPlus} aria-hidden="true" />Add a quantity price for {name}
                    </button>
                    {(r.tiers ?? []).length > 0 && (
                      <button type="button" className={s.pill} onClick={() => { set(setRow(options, key, { tiers: [] })); announce(`${name} uses the item's quantity prices.`); }}>Use the item's quantity prices</button>
                    )}
                  </div>
                </details>
              )}
              <div className={s.comboFoot}>
                <label className={s.check}>
                  <input type="checkbox" checked={!r.sold} onChange={(e) => { set(setSold(options, key, !e.target.checked)); announce(`${name} ${e.target.checked ? "marked not sold" : "back on sale"}.`); }} />
                  Not sold<span className={ed.sr}>: {name}</span>
                </label>
                <label className={s.check}>
                  <input type="radio" name={`${uid}-default`} checked={options.defaultKey === key} disabled={!r.sold} onChange={() => set(setDefault(options, key))} />
                  Show first<span className={ed.sr}>: {name}</span>
                </label>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
