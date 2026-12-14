import { shopCurrency } from "../../../../../lib/priceEntry.js";
import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLayerGroup, faPlus } from "@fortawesome/free-solid-svg-icons";
import { AXIS_PRESETS, CUSTOM_SIZE_STORED, addAxis, addTypeAxes, canAddAxis, clearValuePhoto, pendingPhotoTiles, setValuePhoto, effectiveLimits, emptyOptionsForm, inferPriceAxes, limitMessage, priceLayout, removeAxis } from "@epicmkt/shared";
import { SectionCard } from "../parts.jsx";
import { useProductTypes } from "./useProductTypes.js";
import AxisCard from "./options/AxisCard.jsx";
import CustomSizeEditor from "./options/CustomSizeEditor.jsx";
import Combinations, { SummaryTiles } from "./options/Combinations.jsx";
import PriceModes from "./options/PriceModes.jsx";
import ed from "../editor.module.css";
import s from "./options/options.module.css";

// Item options: colours, sizes, storage, styles. Axes come from the product type; every combination has its own price and stock.
// Every item can open this step (see steps/index.js); saving without touching it changes nothing.
export default function OptionsStep({ form, patch, errors, media }) {
  const { types, planLimits } = useProductTypes();
  const [said, setSaid] = useState("");
  const options = form.options ?? emptyOptionsForm();
  // Which options change the price. null = the seller has not said yet (the plain list of combinations, as before). An existing
  // item starts from what its saved prices already show.
  const [priceAxes, setPriceAxes] = useState(() => { const found = inferPriceAxes(options); return found.length ? found : null; });
  const known = priceAxes === null ? null : priceAxes.filter((k) => options.axes.some((a) => a.key === k));
  const modeLayout = known === null ? null : priceLayout(known);
  const set = (next) => patch("options", next);
  const limits = effectiveLimits(planLimits);
  const type = types.find((t) => t.id === form.productTypeId);
  // A type's own axes ({ key, label, display, scale? }) when it has them, the common ones otherwise. Real types carry axes.
  const typeAxes = Array.isArray(type?.axes) ? type.axes : [];
  const presets = (Array.isArray(type?.axes) && type.axes.length ? type.axes : AXIS_PRESETS).filter((p) => !options.axes.some((a) => a.label.toLowerCase() === p.label.toLowerCase()));
  const found = errors?.options ?? {};
  const roomForAxis = canAddAxis(options, limits);
  const itemPrice = String(form.price ?? "").replace(/,/g, "");
  // A photo chosen for a value while it was still uploading is a marker. Once the upload has its id the marker becomes the real link;
  // if the photo was removed from the item, the value simply has no photo any more.
  const tiles = media?.tiles;
  const listed = media?.manager ? !media.manager.loading && !media.manager.loadError && (tiles ?? []).filter((x) => x.status === "saved").every((x) => x.id) : false;
  useEffect(() => {
    if (!tiles) return;
    let next = options;
    let changed = false;
    for (const a of options.axes) {
      for (const v of a.values) {
        if (v.photoTile && !v.mediaId) {
          const t = tiles.find((x) => x.key === v.photoTile);
          if (t?.id) { next = setValuePhoto(next, a.key, v.id, { mediaId: t.id }); changed = true; }
          else if (!t) { next = clearValuePhoto(next, a.key, v.id); changed = true; }
        } else if (v.mediaId && listed && !tiles.some((x) => x.id === v.mediaId)) {
          next = clearValuePhoto(next, a.key, v.id);   // the photo was deleted in the Media step
          changed = true;
        }
      }
    }
    if (changed) set(next);
  }, [tiles, listed]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (p) => { set(addAxis(options, p, limits)); setSaid(`${p.label || "A new option"} added.`); };

  return (
    <SectionCard id="options" title="Options" why="Colours, sizes or styles buyers choose from. Each combination can have its own price and stock.">
      <div className={s.stack}>
        <p className={ed.sr} role="status" aria-live="polite">{said}</p>

        {options.axes.length === 0 ? (
          <div className={s.start}>
            <p className={s.startTitle}><FontAwesomeIcon icon={faLayerGroup} aria-hidden="true" /> What do buyers choose?</p>
            <p className={s.startText}>Pick one to start. You can add up to {limits.axes} option types, each with up to {limits.values} values. Every combination gets its own price, stock and photo.</p>
            <p className={s.example}><strong>Example:</strong> White bread sold as <em>Festive</em> and <em>Supa Loaf</em>, each in <em>400 g</em>, <em>700 g</em> and <em>900 g</em>. Add <strong>Brand</strong> (Festive, Supa Loaf) and <strong>Weight</strong> (400 g, 700 g, 900 g), then type each price in the table: Festive 400 g KES 65, Supa Loaf 400 g KES 60, and so on.</p>
            {typeAxes.length > 0 && (
              <button type="button" className={`${s.pill} ${s.pillPrimary}`} style={{ justifySelf: "start" }}
                onClick={() => { const r = addTypeAxes(options, typeAxes, limits); set(r.options); setSaid(`${r.added} option ${r.added === 1 ? "type" : "types"} added for ${type.name}.`); }}>
                <FontAwesomeIcon icon={faPlus} aria-hidden="true" />Use the usual options for {type.name} ({typeAxes.map((a) => a.label).join(", ")})
              </button>
            )}
            <ul className={s.presets}>
              {presets.map((p) => <li key={p.label}><button type="button" className={s.pill} onClick={() => start(p)}><FontAwesomeIcon icon={faPlus} aria-hidden="true" />{p.label}</button></li>)}
              <li><button type="button" className={`${s.pill} ${s.pillPrimary}`} onClick={() => start({ label: "", display: "button" })}>Your own</button></li>
            </ul>
          </div>
        ) : (
          <>
            <ol className={s.axes}>
              {options.axes.map((a, i) => (
                <AxisCard key={a.rid ?? a.key} options={options} index={i} set={set} limits={limits} errors={found} announce={setSaid} media={media} onRemove={(k) => set(removeAxis(options, k))} />
              ))}
            </ol>
            <div className={s.stack}>
              <p className={s.counterRow}><span>{options.axes.length} of {limits.axes} option types</span></p>
              {roomForAxis ? (
                <ul className={s.presets}>
                  {presets.slice(0, 4).map((p) => <li key={p.label}><button type="button" className={s.pill} onClick={() => start(p)}><FontAwesomeIcon icon={faPlus} aria-hidden="true" />Add {p.label}</button></li>)}
                  <li><button type="button" className={s.pill} onClick={() => start({ label: "", display: "button" })}>Add your own</button></li>
                </ul>
              ) : (
                <p className={s.limit} role="status">{limitMessage("axes", limits, limits.axes < 3)}</p>
              )}
            </div>
            <SummaryTiles options={options} itemPrice={itemPrice} />
            <PriceModes options={options} set={set} announce={setSaid} itemPrice={itemPrice} itemUnit={form.unit ?? ""} priceAxes={known} setPriceAxes={setPriceAxes} errors={found} />
            <Combinations options={options} set={set} errors={found} announce={setSaid} itemPrice={itemPrice} itemUnit={form.unit ?? ""} tiersAllowed={form.priceType === "from"} hidePrice={modeLayout === "single" || modeLayout === "list" || modeLayout === "grid"} />
            {CUSTOM_SIZE_STORED && shopCurrency() !== "USD" && <CustomSizeEditor options={options} config={form.customSize} set={(v) => patch("customSize", v)} errors={found} announce={setSaid} />}
          </>
        )}
      </div>
    </SectionCard>
  );
}
