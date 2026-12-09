import { labelOf, symbolOf } from "@epicmkt/shared";
import { useId, useMemo, useState } from "react";
import { useCurrencyStore } from "../stores/currency.js";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faMagnifyingGlass, faXmark } from "@fortawesome/free-solid-svg-icons";
import { SORTS } from "../lib/productFilters.js";
import { RANGE_SCALES } from "../lib/sizeFilters.js";
import { sizeLabel } from "../lib/sizeFilterLabels.js";
import { useTypedSearchLog } from "../hooks/useTypedSearchLog.js";
import ShoeSystemSwitch from "./item/ShoeSystemSwitch.jsx";
import styles from "./ProductFilters.module.css";

const toggle = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
const digits = (value) => value.replace(/\D/g, "").slice(0, 9);
const kes = (n) => Number(n).toLocaleString("en-KE", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
// Quick ranges, in whole units of the visitor's currency (the boxes below hold major units: shillings, dollars).
const PRESETS_BY_CURRENCY = {
  KES: [
    { label: "Under 500", min: "", max: "499" },
    { label: "500 – 1,000", min: "500", max: "1000" },
    { label: "1,000 – 5,000", min: "1000", max: "5000" },
    { label: "5,000 +", min: "5000", max: "" }
  ],
  USD: [
    { label: "Under 5", min: "", max: "4" },
    { label: "5 – 20", min: "5", max: "20" },
    { label: "20 – 100", min: "20", max: "100" },
    { label: "100 +", min: "100", max: "" }
  ]
};
const stepFor = (span) => (span > 20000 ? 500 : span > 5000 ? 100 : span > 1000 ? 50 : span > 200 ? 10 : 1);

function Section({ title, open: initial = true, summary, children }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionHead}>
        <button type="button" className={styles.sectionBtn} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
          <span>{title}</span>
          {!open && summary ? <span className={styles.summary}>{summary}</span> : null}
          <FontAwesomeIcon icon={faChevronDown} className={styles.chev} data-open={open || undefined} aria-hidden="true" />
        </button>
      </h3>
      <div id={id} className={styles.sectionBody} hidden={!open}>
        {children}
      </div>
    </section>
  );
}

function Check({ checked, count, disabled, onChange, children }) {
  return (
    <label className={styles.check} data-disabled={disabled || undefined}>
      <input type="checkbox" className={styles.native} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className={styles.box} aria-hidden="true" />
      <span className={styles.label}>{children}</span>
      {count != null && <span className={styles.count}>{count}</span>}
    </label>
  );
}

// A long list that shows its first few rows (and every ticked one) with a "See more" toggle, as on big shops.
function CheckList({ rows, selected, onToggle, limit = 6, noun }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.filter((r, i) => i < limit || selected.includes(r.id));
  const hidden = rows.length - shown.length;
  return (
    <>
      <div className={styles.list}>
        {shown.map((r) => (
          <Check key={r.id} checked={selected.includes(r.id)} count={r.count} disabled={r.count === 0 && !selected.includes(r.id)} onChange={() => onToggle(r.id)}>
            {r.name}
          </Check>
        ))}
      </div>
      {(hidden > 0 || (all && rows.length > limit)) && (
        <button type="button" className={styles.more} onClick={() => setAll((v) => !v)} aria-expanded={all}>
          <FontAwesomeIcon icon={faChevronDown} className={styles.moreChev} data-open={all || undefined} aria-hidden="true" />
          {all ? "See less" : `See ${hidden} more ${noun}`}
        </button>
      )}
    </>
  );
}

function PriceRange({ filters, bounds, onChange }) {
  const currency = useCurrencyStore((st) => st.currency);
  const PRESETS = PRESETS_BY_CURRENCY[currency] ?? PRESETS_BY_CURRENCY.KES;
  const lo = bounds?.min ?? 0;
  const hi = Math.max(bounds?.max ?? 0, lo + 1);
  const step = stepFor(hi - lo);
  const minV = filters.min === "" ? lo : Math.min(Math.max(Number(filters.min), lo), hi);
  const maxV = filters.max === "" ? hi : Math.min(Math.max(Number(filters.max), lo), hi);
  const pct = (v) => ((v - lo) / (hi - lo)) * 100;
  const active = PRESETS.find((p) => p.min === filters.min && p.max === filters.max);

  return (
    <div className={styles.price}>
      {bounds && (
        <div className={styles.slider} style={{ "--from": `${pct(minV)}%`, "--to": `${pct(maxV)}%` }}>
          <div className={styles.track} aria-hidden="true" />
          <input
            type="range"
            className={styles.thumb}
            aria-label="Minimum price"
            min={lo}
            max={hi}
            step={step}
            value={minV}
            onChange={(e) => {
              const v = Math.min(Number(e.target.value), maxV);
              onChange({ min: v <= lo ? "" : String(v) });
            }}
          />
          <input
            type="range"
            className={styles.thumb}
            aria-label="Maximum price"
            min={lo}
            max={hi}
            step={step}
            value={maxV}
            onChange={(e) => {
              const v = Math.max(Number(e.target.value), minV);
              onChange({ max: v >= hi ? "" : String(v) });
            }}
          />
        </div>
      )}
      <div className={styles.fields}>
        <label className={styles.money}>
          <span className={styles.cur}>{labelOf(currency)}</span>
          <input className={styles.moneyInput} inputMode="numeric" aria-label={`Minimum price in ${currency}`} placeholder={bounds ? kes(lo) : "Min"} value={filters.min} onChange={(e) => onChange({ min: digits(e.target.value) })} />
        </label>
        <span aria-hidden="true" className={styles.dash}>to</span>
        <label className={styles.money}>
          <span className={styles.cur}>{labelOf(currency)}</span>
          <input className={styles.moneyInput} inputMode="numeric" aria-label={`Maximum price in ${currency}`} placeholder={bounds ? kes(hi) : "Max"} value={filters.max} onChange={(e) => onChange({ max: digits(e.target.value) })} />
        </label>
      </div>
      <div className={styles.presets} role="group" aria-label="Price ranges">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className={styles.preset} aria-pressed={active === p} onClick={() => onChange(active === p ? { min: "", max: "" } : { min: p.min, max: p.max })}>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// Sizes: one block per scale, so shoe 42 never sits with a dress 42 or a 42-inch screen. A shoe block has the system switch (it only changes
// how each size is written). Length and screen size are ranges.
function RangeGroup({ group, range, onChange }) {
  const cfg = RANGE_SCALES[group.scale];
  const name = group.label.toLowerCase();
  const set = (patch) => onChange({ ...range, ...patch });
  const clean = (v) => v.replace(/[^\d.]/g, "").slice(0, 8);
  return (
    <div className={styles.rangeGroup} role="group" aria-label={group.label}>
      <div className={styles.fields}>
        <label className={styles.money}>
          <span className={styles.cur}>{cfg.unit}</span>
          <input className={styles.moneyInput} inputMode="decimal" aria-label={`Minimum ${name} in ${cfg.unit === "m" ? "metres" : "inches"}`} placeholder={String(group.min)} value={range.min ?? ""} onChange={(e) => set({ min: clean(e.target.value) })} />
        </label>
        <span aria-hidden="true" className={styles.dash}>to</span>
        <label className={styles.money}>
          <span className={styles.cur}>{cfg.unit}</span>
          <input className={styles.moneyInput} inputMode="decimal" aria-label={`Maximum ${name} in ${cfg.unit === "m" ? "metres" : "inches"}`} placeholder={String(group.max)} value={range.max ?? ""} onChange={(e) => set({ max: clean(e.target.value) })} />
        </label>
      </div>
      <p className={styles.rangeHint}>Available from {group.min} to {group.max} {cfg.unit}</p>
    </div>
  );
}

function SizeBlock({ group, filters, counts, onChange, shoeSystem, onShoeSystem }) {
  const heading = useId();
  if (group.mode === "range") {
    return (
      <div className={styles.sizeBlock}>
        <h4 className={styles.sizeHead}>{group.label}</h4>
        <RangeGroup
          group={group}
          range={filters.ranges?.[group.scale] ?? {}}
          onChange={(r) => {
            const next = { ...(filters.ranges ?? {}) };
            if ((r.min ?? "") === "" && (r.max ?? "") === "") delete next[group.scale];
            else next[group.scale] = r;
            onChange({ ranges: next });
          }}
        />
      </div>
    );
  }
  const rows = group.options.map((o) => ({ id: o.key, name: sizeLabel(o.value, shoeSystem), count: counts?.sizes?.get(o.key) ?? o.count }));
  return (
    <div className={styles.sizeBlock} role="group" aria-labelledby={heading}>
      <h4 id={heading} className={styles.sizeHead}>{group.label}</h4>
      {group.scale === "shoe" && <ShoeSystemSwitch system={shoeSystem} onChange={onShoeSystem} />}
      <CheckList rows={rows} selected={filters.sizes ?? []} onToggle={(key) => onChange({ sizes: toggle(filters.sizes ?? [], key) })} noun="sizes" limit={8} />
    </div>
  );
}

const FLAG_ROWS = [
  ["onSale", "On sale"],
  ["flash", "Flash sale"],
  ["photo", "With a photo"]
];
const STORE_ROWS = [
  ["openNow", "Open now"],
  ["verified", "Verified stores"],
  ["featured", "Featured stores"]
];

// Every way to narrow or reorder the products. Each change applies at once and every option shows how many products
// it would leave, so the shopper never ticks a box that empties the list without seeing it coming.
export default function ProductFilters({ filters, facets, counts: liveCounts, categories = [], categoryName, onChange, shoeSystem = "eu", onShoeSystem = () => {} }) {
  const { typed, flush } = useTypedSearchLog();
  const sizeGroups = useMemo(() => facets?.sizes ?? [], [facets]);
  const sizesPicked = (filters.sizes?.length ?? 0) + Object.keys(filters.ranges ?? {}).length;
  const bounds = facets?.price ?? null;
  const currency = useCurrencyStore((st) => st.currency);
  const towns = useMemo(() => facets?.towns ?? [], [facets]);
  const brands = useMemo(() => facets?.brands ?? [], [facets]);

  // Rows keep a fixed order (most products first, judged over the whole catalogue) so they do not jump about as the
  // shopper ticks; only the numbers beside them change. The totals come with the facets, the live counts from the server.
  const totals = useMemo(
    () => ({ categories: new Map((facets?.categories ?? []).map((c) => [c.id, c.count])), towns: new Map(towns.map((t) => [t.slug, t.count])), brands: new Map(brands.map((b) => [b.slug, b.count])) }),
    [facets, towns, brands]
  );
  // Until the live counts arrive the options show the catalogue totals, and the one-off product toggles show no number.
  const counts = liveCounts ?? { categories: totals.categories, towns: totals.towns, brands: totals.brands, flags: {} };

  const categoryRows = useMemo(() => {
    const known = categories.length ? categories : (facets?.categories ?? []).map((c) => ({ id: c.id, name: categoryName(c.id) }));
    return known
      .map((c, i) => ({ id: c.id, name: c.name, count: counts.categories.get(c.id) ?? 0, i }))
      .sort((a, b) => (totals.categories.get(b.id) ?? 0) - (totals.categories.get(a.id) ?? 0) || a.i - b.i);
  }, [categories, facets, counts, totals, categoryName]);
  const townRows = useMemo(
    () => towns.map((t) => ({ id: t.slug, name: t.name, count: counts.towns.get(t.slug) ?? 0 })).sort((a, b) => (totals.towns.get(b.id) ?? 0) - (totals.towns.get(a.id) ?? 0) || a.name.localeCompare(b.name)),
    [towns, counts, totals]
  );

  const brandRows = useMemo(
    () => brands.map((b) => ({ id: b.slug, name: b.name, count: counts.brands?.get(b.slug) ?? 0 })).sort((a, b) => (totals.brands.get(b.id) ?? 0) - (totals.brands.get(a.id) ?? 0) || a.name.localeCompare(b.name)),
    [brands, counts, totals]
  );

  // Colours keep the shared order (black, white, grey ...); the number is how many products each would leave.
  const colourRows = useMemo(
    () => (facets?.colours ?? []).map((c) => ({ ...c, count: liveCounts?.colours?.get(c.id) ?? c.count })),
    [facets, liveCounts]
  );

  const priceSummary = filters.min || filters.max ? `${labelOf(currency)}${symbolOf(currency) ? "" : " "}${filters.min || "0"} – ${filters.max || "any"}` : null;

  return (
    <form
      className={styles.panel}
      aria-label="Product filters"
      onSubmit={(e) => {
        e.preventDefault();
        flush();
      }}
    >
      <div className={styles.top}>
        <div className={styles.search}>
          <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Search products"
            className={styles.searchInput}
            maxLength={80}
            placeholder="Search name, store or town"
            value={filters.q}
            onChange={(e) => {
              typed(e.target.value);
              onChange({ q: e.target.value });
            }}
          />
          {filters.q && (
            <button type="button" className={styles.clear} aria-label="Clear search" onClick={() => onChange({ q: "" })}>
              <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
            </button>
          )}
        </div>
        <label className={styles.sort}>
          <span className={styles.sortLabel}>Sort by</span>
          <select className={styles.select} value={filters.sort} onChange={(e) => onChange({ sort: e.target.value })}>
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>

      <Section title="Price" summary={priceSummary}>
        <PriceRange filters={filters} bounds={bounds} onChange={onChange} />
      </Section>

      <Section title="Category" summary={filters.categories.length ? `${filters.categories.length} selected` : null}>
        <CheckList rows={categoryRows} selected={filters.categories} onToggle={(id) => onChange({ categories: toggle(filters.categories, id) })} noun="categories" />
      </Section>

      <Section title="Product" summary={FLAG_ROWS.filter(([k]) => filters[k]).length ? `${FLAG_ROWS.filter(([k]) => filters[k]).length} selected` : null}>
        <div className={styles.list}>
          {FLAG_ROWS.map(([key, label]) => (
            <Check key={key} checked={filters[key]} count={counts.flags[key]} disabled={counts.flags[key] === 0 && !filters[key]} onChange={(v) => onChange({ [key]: v })}>
              {label}
            </Check>
          ))}
        </div>
      </Section>

      <Section title="Store" open={filters.openNow || filters.verified || filters.featured}>
        <div className={styles.list}>
          {STORE_ROWS.map(([key, label]) => (
            <Check key={key} checked={filters[key]} count={counts.flags[key]} disabled={counts.flags[key] === 0 && !filters[key]} onChange={(v) => onChange({ [key]: v })}>
              {label}
            </Check>
          ))}
        </div>
      </Section>

      {brandRows.length > 1 && (
        <Section title="Brand" open={filters.brands.length > 0} summary={filters.brands.length ? `${filters.brands.length} selected` : null}>
          <CheckList rows={brandRows} selected={filters.brands} onToggle={(id) => onChange({ brands: toggle(filters.brands, id) })} noun="brands" />
        </Section>
      )}

      {colourRows.length > 1 && (
        <Section title="Colour" open={(filters.colours?.length ?? 0) > 0} summary={filters.colours?.length ? `${filters.colours.length} selected` : null}>
          <div className={styles.swatches} role="group" aria-label="Colour">
            {colourRows.map((c) => {
              const on = (filters.colours ?? []).includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  className={styles.swatch}
                  data-multi={c.hex ? undefined : ""}
                  style={c.hex ? { "--sw": c.hex } : undefined}
                  aria-pressed={on}
                  disabled={c.count === 0 && !on}
                  aria-label={`${c.name}, ${c.count} ${c.count === 1 ? "product" : "products"}`}
                  title={`${c.name} (${c.count})`}
                  onClick={() => onChange({ colours: toggle(filters.colours ?? [], c.id) })}
                />
              );
            })}
          </div>
        </Section>
      )}

      {sizeGroups.length > 0 && (
        <Section title="Size" open={sizesPicked > 0} summary={sizesPicked ? `${sizesPicked} selected` : null}>
          {sizeGroups.map((g) => (
            <SizeBlock key={g.scale} group={g} filters={filters} counts={liveCounts} onChange={onChange} shoeSystem={shoeSystem} onShoeSystem={onShoeSystem} />
          ))}
        </Section>
      )}

      {townRows.length > 1 && (
        <Section title="Town" open={filters.towns.length > 0} summary={filters.towns.length ? `${filters.towns.length} selected` : null}>
          <CheckList rows={townRows} selected={filters.towns} onToggle={(id) => onChange({ towns: toggle(filters.towns, id) })} noun="towns" />
        </Section>
      )}
    </form>
  );
}
