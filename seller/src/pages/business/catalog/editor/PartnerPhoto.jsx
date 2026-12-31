import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCamera, faPlug, faXmark } from "@fortawesome/free-solid-svg-icons";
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
  return (
    <div className={styles.photo}>
      <span className={styles.photoTile} aria-hidden={url ? undefined : "true"}>
        {url ? <img src={url} alt={`Picture of ${name || "the other product"}`} /> : <FontAwesomeIcon icon={faPlug} />}
      </span>
      <div className={styles.photoSide}>
        <div className={styles.photoButtons}>
          <label className={styles.photoPick} data-off={named ? undefined : ""}>
            <FontAwesomeIcon icon={faCamera} aria-hidden="true" /> {photo ? "Change picture" : "Add its picture"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className={editorStyles.srFile} disabled={!named}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; take(f); }} />
          </label>
          {photo && (
            <button type="button" className={styles.photoRemove} onClick={() => { setProblem(""); onChange(null); }}>
              <FontAwesomeIcon icon={faXmark} aria-hidden="true" /> Remove
            </button>
          )}
        </div>
        <p className={editorStyles.hint}>
          {named ? "Optional. A photo of the other product, shown to buyers in place of the plug icon. JPG, PNG or WebP." : "Name the device or product first, then you can add its picture."}
        </p>
        {problem && <p className={editorStyles.error} role="alert">{problem}</p>}
      </div>
    </div>
  );
}
