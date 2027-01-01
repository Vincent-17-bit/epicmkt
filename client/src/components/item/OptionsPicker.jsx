import { useEffect, useId, useMemo, useRef, useState } from "react";
import { OptionCard, OptionSelect } from "@epicmkt/ui";
import { axisCards, colourOf, formatCapacityLabel, isColourNamedAxis, photoForRow, photosByLabel, valueForRow } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import { kesText } from "../../lib/flash.js";
import SizeChartLink from "./SizeChartModal.jsx";
import ShoeConversionTable from "./ShoeConversionTable.jsx";
import ShoeSystemSwitch from "./ShoeSystemSwitch.jsx";
import { dimensionsText, isShoeAxis, labelFor, storedOf } from "../../lib/scaleLabels.js";
import { chooseShoeSystem, readShoeSystem, saveShoeSystem } from "../../lib/shoeSystem.js";
import styles from "./OptionsPicker.module.css";

// More than this many values in a list that is not made of swatches or photos: a dropdown.
const DROPDOWN_OVER = 8;

const cardStatus = (card) => (card.available ? "" : card.status === "out_of_stock" ? t("item.optionSoldOut") : t("item.optionUnavailable"));
// Shown in the buyer's wording when the value is a known scale (1024 GB as "1 TB", a shoe as "EU 42 · UK 8 · US 9 (about 27 cm)", a collar as
// "16 in"); otherwise exactly as the seller wrote it, with "1024 GB" read as "1 TB" as before.
function valueLabelFor(item, axis, system) {
  return (value) => {
    const text = labelFor(item, axis, value, { shoeSystem: system });
    return text === value.label ? formatCapacityLabel(value.label) : text;
  };
}

// The axis the "Size chart" link sits beside: the first one that looks like a size, else the first axis.
const SIZE_AXIS = /size|collar|shoe|waist|fit/i;
// Items sized by amount rather than by size: bottles (volume), loaves and packs (weight), timber and bags (length, capacity, dimensions).
const AMOUNT_AXIS = /volume|weight|capacity|length|dimension|thickness|diameter|pack|bottle|loaf|width/i;
const matches = (re) => (a) => re.test(a.key ?? "") || re.test(a.label ?? "");
export const sizeAxisKey = (axes) => (axes.find(matches(SIZE_AXIS)) ?? axes.find(matches(AMOUNT_AXIS)) ?? axes[0])?.key;

// The photo a value points at (`mediaId`), from the item's photos. Any option type can have them: a size, a loaf type, a colour.
const itemPhotos = (item) => [...(item.images ?? []), ...(item.media ?? []).filter((m) => m.kind !== "video")].filter((m) => m?.id && m?.url);
export const photoOf = (item, value) => {
  if (!value?.mediaId) return "";
  return itemPhotos(item).find((m) => m.id === value.mediaId)?.url ?? "";
};

function Group({ item, option, axis, withChart, system, onSystem, guide, onPeek }) {
  const valueLabel = valueLabelFor(item, axis, system);
  const shoe = isShoeAxis(item, axis);
  const headId = useId();
  const refs = useRef(new Map());
  // On a swipeable row the chosen tile is kept in view when the choice comes from elsewhere (a link, the keyboard, "closest match").
  const picked = option.choice[axis.key];
  useEffect(() => {
    const node = refs.current.get(picked);
    const row = node?.parentElement;
    if (!node || !row || row.dataset.rail === undefined || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo?.({ left: Math.max(0, node.offsetLeft - (row.clientWidth - node.offsetWidth) / 2), behavior: "smooth" });
  }, [picked]);
  const { values, showPrice } = axisCards(option.axes, option.variants, option.choice, axis.key);
  if (values.length === 0) return null;

  const current = option.choice[axis.key];
  const currentLabel = valueLabel(axis.values.find((v) => v.id === current) ?? { label: "" });
  // A list whose values have photos is drawn as photo cards, whatever display the seller chose (a colour keeps its swatch).
  const withPhotos = axis.display !== "swatch" && values.some((c) => photoOf(item, c.value));
  // A colour choice with no photo still shows its colour: the seller's own swatch, else one read from the name ("Black", "Space Grey",
  // "Black/Red"). A value the name does not describe falls back to a card with its name and price.
  const colourish = isColourNamedAxis(axis);
  const swatchOf = (value) => (axis.display === "swatch" || (colourish && !photoOf(item, value)) ? value.color || colourOf(value.label) : "");
  const asSelect = !withPhotos && !colourish && (axis.display === "dropdown" || (!["swatch", "image-card"].includes(axis.display) && values.length > DROPDOWN_OVER));
  const money = (n) => kesText(n);
  const rail = withPhotos || axis.display === "image-card";

  // "Color: Grey". Polite and atomic: when the choice changes a screen reader says the whole line once, and not on first load.
  const header = (
    <span id={headId} className={styles.header} aria-live="polite" aria-atomic="true">
      {axis.label}: <strong className={styles.value}>{currentLabel}</strong>
    </span>
  );
  // "Size chart" link beside the size selector; hidden when the item has no chart (SizeChartLink returns null).
  const rawCurrent = axis.values.find((v) => v.id === current)?.label ?? "";
  const chartLink = withChart ? <SizeChartLink chart={item.sizeChart} selected={rawCurrent} extra={shoe ? <ShoeConversionTable /> : null} {...guide} /> : null;
  // The shoe system switch: the buyer's choice is remembered. The selected size does not change, only how it is written.
  const systemSwitch = shoe ? <ShoeSystemSwitch system={system} onChange={onSystem} /> : null;

  if (asSelect) {
    return (
      <div className={styles.group}>
        <p className={styles.live} aria-live="polite" aria-atomic="true">{axis.label}: {currentLabel}</p>
        {chartLink}
        {systemSwitch}
        <OptionSelect
          label={axis.label}
          value={current}
          onChange={(id) => option.select(axis.key, id)}
          items={values.map((card) => ({
            id: card.value.id,
            label: valueLabel(card.value),
            unavailable: !card.available,
            suffix: [showPrice && card.price !== null ? money(card.price) : "", cardStatus(card)].filter(Boolean).join(", ")
          }))}
        />
      </div>
    );
  }

  // Arrow keys move the choice within the group (radio group behaviour): next/previous with wrap, Home and End. The checked card
  // is the only one in the tab order.
  const move = (index, step) => {
    const to = (index + step + values.length) % values.length;
    option.select(axis.key, values[to].value.id);
    refs.current.get(values[to].value.id)?.focus();
  };
  const onKeyDown = (index) => (event) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (event.key in keys) {
      event.preventDefault();
      move(index, keys[event.key]);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      move(event.key === "Home" ? -1 : values.length, event.key === "Home" ? 1 : -1);
    }
  };

  return (
    <div className={styles.group}>
      <div className={styles.headLine}>
        {header}
        {chartLink && <span className={styles.chartSlot}>{chartLink}</span>}
      </div>
      {systemSwitch}
      <div role="radiogroup" aria-labelledby={headId} className={rail ? `${styles.cards} ${styles.rail}` : styles.cards} data-rail={rail ? "" : undefined}>
        {values.map((card, index) => {
          const value = card.value;
          const selected = value.id === current;
          return (
            <OptionCard
              key={value.id}
              ref={(node) => (node ? refs.current.set(value.id, node) : refs.current.delete(value.id))}
              label={valueLabel(value)}
              selected={selected}
              unavailable={!card.available}
              unavailableText={cardStatus(card)}
              price={showPrice && card.price !== null ? money(card.price) : ""}
              was={showPrice && card.was !== null ? money(card.was) : ""}
              wasLabel={t("item.was")}
              swatch={swatchOf(value)}
              imageUrl={withPhotos || axis.display === "image-card" ? photoOf(item, value) : ""}
              compact={!withPhotos && !colourish && (axis.display === "button" || axis.display === "dropdown")}
              tabIndex={selected ? 0 : -1}
              onSelect={() => option.select(axis.key, value.id)}
              onKeyDown={onKeyDown(index)}
              onPointerEnter={onPeek && value.mediaId ? (e) => e.pointerType === "mouse" && onPeek(value.mediaId) : undefined}
              onPointerLeave={onPeek && value.mediaId ? () => onPeek(null) : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}

// The option groups of an item, one per axis in the seller's order. A dependent axis (Capacity after Style) lists only what exists
// for the choice before it. A combination the seller does not sell can still be picked (it is dashed, not hidden); then the page
// says so and shows no price.
export default function OptionsPicker({ item, option, onPeek }) {
  const chartAxis = sizeAxisKey(option.axes);
  // The buyer's shoe system (remembered on this device) wins; else the item's own default; else EU.
  const [buyer, setBuyer] = useState(() => readShoeSystem());
  const firstShoe = option.axes.map((a) => a.values?.map((v) => storedOf(item, a, v)).find((v) => v?.scale === "shoe")).find(Boolean);
  const system = chooseShoeSystem(buyer, firstShoe?.system);
  const onSystem = (id) => {
    setBuyer(id);
    saveShoeSystem(id);
  };
  const size = dimensionsText(option.variant?.dimensions);
  // What the size guide needs from the page: each row's photo (the photo of the option value it stands for), whether a row can be
  // chosen, and choosing it. A row stands for an option value when one of its cells names it ("Large", or "700g" in a weight column).
  const photos = useMemo(() => photosByLabel(option.axes, itemPhotos(item)), [option.axes, item]);
  const guide = {
    photoFor: (row) => photoForRow(photos, row)?.url ?? null,
    pickable: (row) => Boolean(valueForRow(option.axes, row)),
    onPick: (row) => { const hit = valueForRow(option.axes, row); if (hit) option.select(hit.axisKey, hit.valueId); }
  };
  return (
    <div className={styles.picker}>
      {option.axes.map((axis) => (
        <Group key={axis.key} item={item} option={option} axis={axis} system={system} onSystem={onSystem} withChart={Boolean(item?.sizeChart) && axis.key === chartAxis} guide={guide} onPeek={onPeek} />
      ))}
      {size && (
        <p className={styles.headLine} data-testid="variant-dimensions">
          {t("item.dimensions")}: <strong className={styles.value}>{size}</strong>
        </p>
      )}
      {!option.variant && (
        <p className={styles.note} role="status">
          {t("item.optionNotSold")}
        </p>
      )}
    </div>
  );
}
