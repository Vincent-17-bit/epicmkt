import { useEffect, useId, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBell, faChevronDown, faClock, faComment, faDatabase, faGlobe, faHeadset, faLocationDot, faPalette, faShieldHalved, faTags, faTruck } from "@fortawesome/free-solid-svg-icons";
import styles from "./settings.module.css";

// Each section gets a round icon and one line saying what it is for, so every tab opens the same way.
const META = {
  location: [faLocationDot, "Where shoppers find your shop."],
  delivery: [faTruck, "Whether you deliver, and where."],
  overseas: [faGlobe, "Countries you ship to abroad."],
  hours: [faClock, "When your shop is open."],
  account: [faShieldHalved, "Sign-in, phone and devices."],
  notifications: [faBell, "What we alert you about, and how."],
  appearance: [faPalette, "Theme, text size and display."],
  catalog: [faTags, "Starting values for new items."],
  messaging: [faComment, "How replies and chats behave."],
  data: [faDatabase, "Your data, export and closing."],
  contact: [faHeadset, "Reach the EpicMKT team."]
};

export function Section({ id, title, children }) {
  const [icon, blurb] = META[id] ?? [];
  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-h`}>
      <header className={styles.sectionHead}>
        {icon && <span className={styles.sectionIcon} aria-hidden="true"><FontAwesomeIcon icon={icon} /></span>}
        <div className={styles.sectionHeadText}>
          <h2 id={`${id}-h`} className={styles.sectionTitle}>{title}</h2>
          {blurb && <p className={styles.sectionBlurb}>{blurb}</p>}
        </div>
      </header>
      <div className={styles.rows}>{children}</div>
    </section>
  );
}

export function Row({ label, hint, children, stack, id }) {
  return (
    <div className={styles.row} data-stack={stack ? "true" : undefined}>
      {label && (
        <div className={styles.rowText}>
          <p className={styles.rowLabel} id={id}>{label}</p>
          {hint && <p className={styles.rowHint}>{hint}</p>}
        </div>
      )}
      <div className={styles.rowControl}>{children}</div>
    </div>
  );
}

export function Disclosure({ title, children }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.disclosure}>
      <button type="button" className={styles.disclosureBtn} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>{title}</span>
        <FontAwesomeIcon icon={faChevronDown} className={styles.chevron} aria-hidden="true" />
      </button>
      {open && <div id={id} className={styles.disclosureBody}>{children}</div>}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled, describedBy, title }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-describedby={describedBy} disabled={disabled} title={title} className={styles.switch} onClick={() => onChange(!checked)}>
      <span className={styles.knob} aria-hidden="true" />
    </button>
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={styles.segBtn} onClick={() => value !== o.value && onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Select({ value, onChange, options, label, disabled }) {
  return (
    <select className={styles.select} value={value} aria-label={label} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

// A text box that saves when you leave it or press Enter, and shows why a value is not accepted.
export function CommitField({ label, value, onCommit, validate, multiline, maxLength, hint, placeholder, disabled, type = "text", inputMode, rows = 3, liveError, counter, onDraft, hideLabel }) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState(null);
  useEffect(() => { setDraft(value); setError(null); onDraft?.(value); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const problem = validate ? validate(draft) : null;
  const shown = error ?? (liveError && draft !== value ? problem : null);
  const commit = () => {
    if (draft === value) { setError(null); return; }
    const p = validate ? validate(draft) : null;
    if (p) { setError(p); return; }
    setError(null);
    onCommit(draft);
  };
  const common = {
    id, value: draft, maxLength: undefined, placeholder, disabled, inputMode,
    className: multiline ? styles.textarea : styles.input,
    "aria-invalid": shown ? "true" : undefined,
    "aria-describedby": shown ? `${id}-e` : hint ? `${id}-h` : undefined,
    onChange: (e) => { setDraft(e.target.value); onDraft?.(e.target.value); if (error) setError(null); },
    onBlur: commit
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={hideLabel ? styles.srOnly : styles.fieldLabel}>{label}</label>
      {multiline ? <textarea rows={rows} {...common} /> : <input type={type} {...common} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />}
      {counter && <p className={styles.counter} aria-live="off">{draft.length} / {maxLength}</p>}
      {hint && !shown && <p id={`${id}-h`} className={styles.rowHint}>{hint}</p>}
      {shown && <p id={`${id}-e`} className={styles.error} role="alert">{shown}</p>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }) {
  return <span className={styles.badge} data-tone={tone}>{children}</span>;
}
