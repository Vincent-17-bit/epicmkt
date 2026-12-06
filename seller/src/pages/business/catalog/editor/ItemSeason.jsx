import { useId } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGift } from "@fortawesome/free-solid-svg-icons";
import { SEASON_LIMITS, businessDay, checkGift, checkItemWindow } from "@epicmkt/shared";
import styles from "./sections.module.css";
import editorStyles from "./editor.module.css";

export const SEASON_EMPTY = { tagged: false, giftTitle: "", giftNote: "", from: "", until: "" };

/** Part of the live season (Christmas and the like), with an optional free gift. Free for every shop; it drops by itself when the season ends. */
export default function ItemSeason({ season, value, onChange }) {
  const uid = useId();
  const problem = checkGift(value.giftTitle, value.giftNote);
  const today = businessDay();
  const windowProblem = value.tagged ? checkItemWindow(season, value.from, value.until, today) : null;
  const first = season.startsOn && season.startsOn > today ? season.startsOn : today;
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  return (
    <div className={styles.seasonBox} data-area="season">
      <label className={styles.seasonSwitch}>
        <input type="checkbox" checked={value.tagged} onChange={(e) => onChange({ ...value, tagged: e.target.checked })} />
        <span>Part of {season.name}</span>
      </label>
      <p className={styles.seasonStatus} data-area="season-status" data-state={season.upcoming ? "soon" : "live"}>
        {season.upcoming ? `${season.name} starts on ${season.startsOn} and ends on ${season.endsOn}. You can set this item up now. Buyers see it only once the season starts.` : `${season.name} is live now and ends on ${season.endsOn}.`}
      </p>
      <p className={editorStyles.hint}>When the season ends, or EpicMKT ends it earlier, the tick and the gift drop by themselves and the item is back to normal. Nothing else about your item changes.</p>
      {value.tagged && (
        <div className={styles.seasonGift}>
          <div className={styles.seasonDates} data-area="season-dates">
            <label className={styles.shipLabel}>
              Show from
              <input type="date" className={styles.shipSelect} value={value.from} min={first} max={season.endsOn} onChange={set("from")} />
            </label>
            <label className={styles.shipLabel}>
              Show until
              <input type="date" className={styles.shipSelect} value={value.until} min={value.from || first} max={season.endsOn} onChange={set("until")} />
            </label>
          </div>
          <p className={editorStyles.hint}>{value.from && value.until ? `Buyers see it from ${value.from} to ${value.until}, then it drops by itself.` : `Leave both empty to show it for the whole season (${season.startsOn ? `${season.startsOn} to ` : "until "}${season.endsOn}).`}</p>
          <label htmlFor={`${uid}-gift`} className={styles.shipLabel}>Free gift with this item (optional)</label>
          <input id={`${uid}-gift`} className={styles.shipSelect} type="text" maxLength={SEASON_LIMITS.giftTitle} placeholder="A free Christmas tree" value={value.giftTitle} onChange={set("giftTitle")} />
          <label htmlFor={`${uid}-note`} className={styles.shipLabel}>When the gift applies</label>
          <input id={`${uid}-note`} className={styles.shipSelect} type="text" maxLength={SEASON_LIMITS.giftNote} placeholder="Buy 2 at KES 200 each" value={value.giftNote} onChange={set("giftNote")} disabled={!value.giftTitle.trim()} />
          {value.giftTitle.trim() && !problem && (
            <span className={styles.shipPill} aria-label="How buyers see this">
              <FontAwesomeIcon icon={faGift} className={styles.shipIcon} aria-hidden="true" /> {value.giftNote.trim() ? `${value.giftNote.trim()}: ` : ""}{value.giftTitle.trim()}
            </span>
          )}
        </div>
      )}
      {windowProblem && <p className={editorStyles.error} role="alert">Pick a start and an end day inside the season, in order.</p>}
      {problem && <p className={editorStyles.error} role="alert">{problem === "invalid_gift_title" ? "Name the gift in 2 to 60 characters." : "Keep the note under 160 characters."}</p>}
    </div>
  );
}
