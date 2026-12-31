import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCamera, faXmark } from "@fortawesome/free-solid-svg-icons";
import editorStyles from "./editor.module.css";
import styles from "./WorksWithEditor.module.css";

// The optional picture of the other product. It is a page picture (migration 0138), so it uses no photo slot, and it is uploaded on Save.
// Without one, buyers see the plug icon.
export default function PartnerPhoto({ extras, photo, name, onChange }) {
  const [problem, setProblem] = useState("");
  const url = extras.pic(photo)?.url ?? null;
  const named = Boolean(String(name ?? "").trim());
  const take = async (file) => {
    setProblem("");
    if (!file) return;
    const r = await extras.add(file);
    if (r.error) setProblem(r.error);
    else onChange({ pending: r.key });
  };
  const label = photo ? "Change picture" : "Add picture";
  return (
    <div className={styles.photo} role="group" aria-labelledby="ww-photo-title">
      <p id="ww-photo-title" className={styles.photoTitle}>Picture of the other product (optional)</p>
      {/* The box is the button: tap it to choose a picture. The whole picture shows, as buyers will see it. */}
      <label className={styles.photoBox} data-off={named ? undefined : ""} data-has={url ? "" : undefined}>
        {url ? (
          <img src={url} alt={`Picture of ${name || "the other product"}`} />
        ) : (
          <span className={styles.photoEmpty}>
            <FontAwesomeIcon icon={faCamera} aria-hidden="true" />
            <span>{label}</span>
          </span>
        )}
        <input type="file" accept="image/jpeg,image/png,image/webp" className={editorStyles.srFile} disabled={!named} aria-label={label}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; take(f); }} />
      </label>
      {photo && (
        <div className={styles.photoButtons}>
          <span className={styles.photoChange} aria-hidden="true">Tap the picture to change it</span>
          <button type="button" className={styles.photoRemove} onClick={() => { setProblem(""); onChange(null); }}>
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" /> Remove
          </button>
        </div>
      )}
      <p className={editorStyles.hint}>
        {named ? "Buyers see it in place of the plug icon. JPG, PNG or WebP." : "Name the device or product above first."}
      </p>
      {problem && <p className={editorStyles.error} role="alert">{problem}</p>}
    </div>
  );
}
