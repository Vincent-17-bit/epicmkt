import { TRACKER } from "@epicmkt/shared";
import styles from "./catalog.module.css";

// One word for each count, for the dropdown that replaces the tiles on phones and watches.
const WORD = {
  total: "Total", available: "Available", limited_stock: "Limited", out_of_stock: "Sold-out", seasonal: "Seasonal", by_appointment: "Booking",
  coming_soon: "Upcoming", hidden_me: "Hidden", hidden_admin: "Blocked", draft: "Drafts", no_photo: "Photoless", stale_price: "Stale",
  low_stock: "Low", reported: "Reported", flagged: "Flagged",
};

// Wide screens show every count as a tile. Small screens show the same filters as one dropdown, so they take one line.
export default function Tracker({ stats, activeKey, onPick }) {
  return (
    <>
      <ul className={styles.tracker} aria-label="Item counts">
        {TRACKER.map((t) => (
          <li key={t.key}>
            <button type="button" className={styles.tile} aria-pressed={activeKey === t.key} onClick={() => onPick(t.key)} data-testid={`tile-${t.key}`}>
              <span className={styles.tileCount}>{stats[t.key] ?? 0}</span>
              <span className={styles.tileLabel}>{t.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <label className={styles.trackerPick}>
        <span className={styles.trackerPickLabel}>Show</span>
        <select className={styles.select} value={activeKey ?? ""} onChange={(e) => e.target.value && onPick(e.target.value)} aria-label="Show items" data-testid="tracker-select">
          {activeKey === null || activeKey === undefined ? <option value="">Choose a filter</option> : null}
          {TRACKER.map((t) => <option key={t.key} value={t.key}>{WORD[t.key] ?? t.label} ({stats[t.key] ?? 0})</option>)}
        </select>
      </label>
    </>
  );
}
