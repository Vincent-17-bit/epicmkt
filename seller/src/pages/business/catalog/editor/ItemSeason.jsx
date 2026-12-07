import { useId, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBolt, faCalendarDays, faCheck, faEgg, faGift, faMoon, faTree } from "@fortawesome/free-solid-svg-icons";
import { SEASON_LIMITS, businessDay, checkGift, checkItemWindow } from "@epicmkt/shared";
import styles from "./ItemSeason.module.css";

export const SEASON_EMPTY = { tagged: false, giftTitle: "", giftNote: "", from: "", until: "" };

const ICON = { christmas: faTree, ramadhan: faMoon, easter: faEgg, blackfriday: faBolt };
const show = (iso) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");

function Switch({ checked, onChange, title, hint, id }) {
  return (
    <label className={styles.switchCard} data-on={checked || undefined} htmlFor={id}>
      <input id={id} type="checkbox" role="switch" className={styles.switchInput} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={styles.track} aria-hidden="true"><i /></span>
      <span className={styles.switchText}>
        <b>{title}</b>
        <small>{hint}</small>
      </span>
    </label>
  );
}

/**
 * The season card in the item editor: one clear switch, then three short steps. Free for every shop.
 * 1 When it shows (the whole season, or the shop's own dates). 2 An optional free gift. 3 How buyers will see it.
 */
export default function ItemSeason({ season, value, onChange }) {
  const uid = useId();
  const today = businessDay(Date.now());
  const first = season.startsOn && season.startsOn > today ? season.startsOn : today;
  const [customOn, setCustom] = useState(false);
  const [giftOn, setGiftOpen] = useState(false);
  const custom = customOn || Boolean(value.from);
  const giftOpen = giftOn || Boolean(value.giftTitle);
  const giftProblem = checkGift(value.giftTitle, value.giftNote);
  const dateProblem = value.tagged && custom ? checkItemWindow(season, value.from, value.until, today) : null;
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  const wholeSeason = `${season.startsOn && season.startsOn > today ? show(season.startsOn) : "Now"} to ${show(season.endsOn)}`;
  const status = season.upcoming ? `Starts ${show(season.startsOn)}` : `Live now · ends ${show(season.endsOn)}`;
  const gift = value.giftTitle.trim();

  const pickWhole = () => { setCustom(false); onChange({ ...value, from: "", until: "" }); };
  const pickCustom = () => { setCustom(true); onChange({ ...value, from: value.from || first, until: value.until || season.endsOn }); };
  const toggleGift = (on) => { setGiftOpen(on); if (!on) onChange({ ...value, giftTitle: "", giftNote: "" }); };

  return (
    <div className={styles.card} data-season={season.theme} data-area="season">
      <header className={styles.head}>
        <span className={styles.badge} aria-hidden="true"><FontAwesomeIcon icon={ICON[season.theme] ?? faGift} /></span>
        <div className={styles.headText}>
          <p className={styles.kicker}>Season, free for every shop</p>
          <h3 className={styles.name}>{season.name}</h3>
        </div>
        <span className={styles.pill} data-state={season.upcoming ? "soon" : "live"} data-area="season-status">{status}</span>
      </header>

      <div className={styles.body}>
        <Switch
          id={`${uid}-tag`}
          checked={value.tagged}
          onChange={(tagged) => onChange({ ...value, tagged })}
          title={`Add this item to ${season.name}`}
          hint={value.tagged ? "On. Buyers see it in the season picks on the home page." : "Off. Nothing changes for this item."}
        />

        {value.tagged && (
          <>
            <fieldset className={styles.step}>
              <legend><span className={styles.num}>1</span> When should it show?</legend>
              <div className={styles.choices}>
                <label className={styles.choice} data-on={!custom || undefined}>
                  <input type="radio" name={`${uid}-when`} checked={!custom} onChange={pickWhole} />
                  <span><b>The whole season</b><small>{wholeSeason}</small></span>
                </label>
                <label className={styles.choice} data-on={custom || undefined}>
                  <input type="radio" name={`${uid}-when`} checked={custom} onChange={pickCustom} />
                  <span><b>My own dates</b><small>Start and stop inside the season</small></span>
                </label>
              </div>
              {custom && (
                <div className={styles.dates} data-area="season-dates">
                  <label>
                    <span>Show from</span>
                    <input type="date" value={value.from} min={first} max={season.endsOn} onChange={set("from")} />
                  </label>
                  <label>
                    <span>Show until</span>
                    <input type="date" value={value.until} min={value.from || first} max={season.endsOn} onChange={set("until")} />
                  </label>
                </div>
              )}
              {custom && !dateProblem && value.from && value.until && (
                <p className={styles.ok}><FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" /> Buyers see it from {show(value.from)} to {show(value.until)}, then it drops by itself.</p>
              )}
              {dateProblem && <p className={styles.error} role="alert">Pick a start and an end day inside the season, in order.</p>}
            </fieldset>

            <fieldset className={styles.step}>
              <legend><span className={styles.num}>2</span> A free gift <em>(optional)</em></legend>
              <Switch
                id={`${uid}-gift-on`}
                checked={giftOpen}
                onChange={toggleGift}
                title="Give a free gift with this item"
                hint={giftOpen ? "Buyers see the gift on the item and in the picks." : "For example: buy 2 chapati pans, get a free Christmas tree."}
              />
              {giftOpen && (
                <div className={styles.fields}>
                  <label htmlFor={`${uid}-gift`}>What is the gift?</label>
                  <input id={`${uid}-gift`} type="text" maxLength={SEASON_LIMITS.giftTitle} placeholder="A free Christmas tree" value={value.giftTitle} onChange={set("giftTitle")} />
                  <label htmlFor={`${uid}-note`}>When does the buyer get it? <em>(optional)</em></label>
                  <input id={`${uid}-note`} type="text" maxLength={SEASON_LIMITS.giftNote} placeholder="Buy 2 at KES 200 each" value={value.giftNote} onChange={set("giftNote")} disabled={!gift} />
                  {giftProblem && <p className={styles.error} role="alert">{giftProblem === "invalid_gift_title" ? "Name the gift in 2 to 60 characters." : "Keep the note under 160 characters."}</p>}
                </div>
              )}
            </fieldset>

            <div className={styles.preview} aria-label="How buyers see this">
              <p className={styles.previewTitle}>How buyers see it</p>
              <div className={styles.previewCard}>
                <span className={styles.previewTag}>{season.name.split(" ")[0].toUpperCase()}</span>
                {gift && !giftProblem ? (
                  <span className={styles.previewGift}>
                    <FontAwesomeIcon icon={faGift} aria-hidden="true" />
                    <span><small>With this item</small>{value.giftNote.trim() ? `${value.giftNote.trim()}: ` : ""}{gift}</span>
                  </span>
                ) : (
                  <span className={styles.previewPlain}>Shown in the {season.name} picks</span>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <p className={styles.foot}>
        <FontAwesomeIcon icon={faCheck} aria-hidden="true" /> When the season ends, or EpicMKT ends it earlier, the tick and the gift drop by themselves. Nothing else about your item changes.
      </p>
    </div>
  );
}
