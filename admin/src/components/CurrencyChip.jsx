import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faCoins } from "@fortawesome/free-solid-svg-icons";
import { moneyIn } from "@epicmkt/shared";
import { setAdminView, useAdminView, useKesPerUsd, useRateIsLive } from "../lib/displayCurrency.js";

const CHOICES = [
  { id: "own", label: "As each shop saved it" },
  { id: "KES", label: "KES" },
  { id: "USD", label: "USD" }
];

const rateText = (rate) => moneyIn(rate, "KES").replace("KES ", "1 USD = KES ");

/**
 * Header dropdown for how the admin reads money: each shop's own currency as saved, all in KES, or all in USD. Display only.
 * `confirmLeave` is asked before a switch, because a switch redraws the page and clears anything typed and not yet saved.
 */
export default function CurrencyChip({ confirmLeave = () => true }) {
  const view = useAdminView();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  return (
    <label className="admin-currency" title={`${rateText(rate)}${live ? "" : " (estimate: today's rate could not be read)"}. This only changes how amounts are shown.`} data-testid="currency-chip">
      <FontAwesomeIcon icon={faCoins} aria-hidden="true" />
      {view === "own" ? null : <span className="admin-currency__code" aria-hidden="true">{view}</span>}
      <FontAwesomeIcon icon={faChevronDown} className="admin-currency__caret" aria-hidden="true" />
      <span className="sr-only">Show amounts in</span>
      <select value={view} onChange={(e) => { if (confirmLeave()) setAdminView(e.target.value); }}>
        {CHOICES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </label>
  );
}

/** Shown only while amounts are converted: says so, at what rate, and how to go back. */
export function ConvertedNote() {
  const view = useAdminView();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  if (view === "own") return null;
  return (
    <p className="admin-currency-note" role="status" data-testid="converted-note">
      Showing {view} at {rateText(rate)}{live ? "" : " (estimate)"}. Display only; payments are made in KES.{" "}
      <button type="button" onClick={() => setAdminView("own")}>Show each shop as saved</button>
    </p>
  );
}
