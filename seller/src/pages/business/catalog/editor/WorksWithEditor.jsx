import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { ItemWorksWith } from "@epicmkt/ui";
import { WORKS_WITH_LIMITS as L, checkWorksWith } from "@epicmkt/shared";
import { Field } from "./parts.jsx";
import PartnerPhoto from "./PartnerPhoto.jsx";
import editorStyles from "./editor.module.css";
import styles from "./WorksWithEditor.module.css";

const EXAMPLES = [
  { title: "Smart light strip", rows: [["Needs or works with", "Alexa device, Optional"], ["Heading name", "Alexa"], ["One line", "Add voice control with an Alexa device"], ["Together", "Alexa, turn on the lights"]] },
  { title: "Phone case", rows: [["Compatible with", "iPhone 15, iPhone 15 Pro, Samsung S24"], ["One line", "Snap-fit, all buttons covered"]] }
];

export default function WorksWithEditor({ value, onChange, partners = [], errors, focusOn, picture = null, extras = null }) {
  const [draft, setDraft] = useState("");
  const set = (patch) => onChange({ ...value, ...patch });
  // The preview shows the chosen picture from this device or the saved one.
  const photoUrl = extras?.pic?.(value.photo)?.url ?? "";
  const preview = checkWorksWith({ ...value, image: photoUrl }).value;
  const fits = value.fits ?? [];
  // The heading name a quick pick suggests, "Alexa device" -> "Alexa". A name the seller typed themselves is kept.
  const nameFor = (p) => String(p ?? "").replace(/\s+(device|devices)$/i, "");
  const pick = (p) => set({ partner: p, label: !value.label || value.label === nameFor(value.partner) ? nameFor(p) : value.label });
  const addFit = (raw) => {
    const parts = String(raw).split(/[,\n]/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
    if (!parts.length) return;
    const have = new Set(fits.map((x) => x.toLowerCase()));
    const next = [...fits];
    parts.forEach((p) => {
      if (!have.has(p.toLowerCase()) && next.length < L.fits) {
        have.add(p.toLowerCase());
        next.push(p);
      }
    });
    set({ fits: next });
    setDraft("");
  };

  return (
    <div className={`${editorStyles.subBlock} ${styles.block}`} data-area="worksWith">
      <h3 className={editorStyles.subTitle}>Works with and Compatible with (optional)</h3>
      <p className={editorStyles.hint}>
        Help buyers pick the right one. Use "Works with" when this item needs another product to do its job, like a light strip that needs an Alexa device for voice control. Use "Compatible with" for the models it fits, like phones, printers or cars.
      </p>
      <details className={styles.help}>
        <summary>How to fill this in</summary>
        <div className={styles.examples}>
          {EXAMPLES.map((ex) => (
            <div key={ex.title}>
              <h4>{ex.title}</h4>
              <dl>
                {ex.rows.map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </details>
      {partners.length > 0 && (
        <div className={styles.quick} role="group" aria-label="Quick picks">
          {partners.map((p) => (
            <button key={p} type="button" className={styles.pick} data-on={value.partner === p ? "" : undefined} aria-pressed={value.partner === p} onClick={() => pick(p)}>
              {p}
            </button>
          ))}
        </div>
      )}
      <Field name="ww-partner" label="Needs or works with (device or product)" area="worksWith" max={L.partner} value={value.partner} error={errors?.partner} placeholder="Alexa device" onChange={(e) => set({ partner: e.target.value })} />
      <fieldset className={styles.req}>
        <legend className={editorStyles.hint}>Does the buyer need it?</legend>
        <label><input type="radio" name="ww-required" checked={value.required} onChange={() => set({ required: true })} /> Required</label>
        <label><input type="radio" name="ww-required" checked={!value.required} onChange={() => set({ required: false })} /> Optional</label>
      </fieldset>
      {extras && <PartnerPhoto extras={extras} photo={value.photo ?? null} name={value.partner} onChange={(photo) => set({ photo })} />}
      <Field name="ww-label" label="Name shown in the heading, as in Works with ..." area="worksWith" max={L.label} value={value.label} error={errors?.label} placeholder="Alexa" onChange={(e) => set({ label: e.target.value })} />
      <Field name="ww-note" label="One line explaining it" area="worksWith" max={L.note} value={value.note} error={errors?.note} placeholder="Add voice control by combining with an Alexa device" onChange={(e) => set({ note: e.target.value })} />
      <Field name="ww-result" label="What the buyer gets together (example)" area="worksWith" max={L.result} value={value.result} error={errors?.result} placeholder="Alexa, turn on the living room lights." onChange={(e) => set({ result: e.target.value })} />
      <div className={styles.fits}>
        <label htmlFor="ww-fit" className={editorStyles.hint}>Compatible with: type a model, brand or vehicle and press Add (up to {L.fits})</label>
        <div className={styles.fitRow}>
          <input id="ww-fit" data-focus="ww-fits" className={styles.fitInput} value={draft} maxLength={L.fits * (L.fit + 2)} placeholder="Toyota Fielder 2012, iPhone 15" onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addFit(draft); } }} />
          <button type="button" className={styles.add} onClick={() => addFit(draft)} disabled={!draft.trim() || fits.length >= L.fits}>Add</button>
        </div>
        {errors?.fits && <p className={editorStyles.error} role="alert">{errors.fits}</p>}
        {fits.length > 0 && (
          <ul className={styles.chips}>
            {fits.map((f) => (
              <li key={f} className={styles.chip}>
                <span>{f}</span>
                <button type="button" aria-label={`Remove ${f}`} onClick={() => set({ fits: fits.filter((x) => x !== f) })}><FontAwesomeIcon icon={faXmark} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {preview && (
        <div className={styles.seen}>
          <p className={styles.seenLead}>What buyers see on the item page. Your first photo is shown whole, whatever its shape.</p>
          <ItemWorksWith worksWith={preview} picture={picture} />
        </div>
      )}
    </div>
  );
}
