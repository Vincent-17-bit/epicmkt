import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCoins } from "@fortawesome/free-solid-svg-icons";
import { moneyIn } from "@epicmkt/shared";
import Dropdown from "./Dropdown.jsx";
import { setAdminView, useAdminView, useKesPerUsd, useRateIsLive } from "../lib/displayCurrency.js";

const CHOICES = [
  { value: "own", hint: "Auto", label: "As each shop saved it" },
  { value: "KES", hint: "KSh", label: "Kenya shillings (KES)" },
  { value: "USD", hint: "$", label: "US dollars (USD)" }
];

const rateText = (rate) => moneyIn(rate, "KES").replace("KES ", "1 USD = KES ");

/**
 * Header menu for how the admin reads money: each shop's own currency as saved, all in KES, or all in USD. Display only.
 * `confirmLeave` is asked before a switch, because a switch redraws the page and clears anything typed and not yet saved.
 */
export default function CurrencyChip({ confirmLeave = () => true }) {
  const view = useAdminView();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  return (
    <div data-testid="currency-chip">
      <Dropdown
        className="admin-currency"
        label={view === "own" ? "Show amounts in" : `Show amounts in: ${view}`}
        buttonProps={{ title: "Show amounts in" }}
        groups={[{ options: CHOICES }]}
        value={view}
        onChange={(next) => { if (confirmLeave()) setAdminView(next); }}
        footer={<p className="admin-currency__rate">{rateText(rate)}{live ? "" : " (estimate: today's rate could not be read)"}. Only changes how amounts are shown.</p>}
      >
        <span className="dropdown__value">
          <FontAwesomeIcon icon={faCoins} aria-hidden="true" />
          {view === "own" ? null : <span className="admin-currency__code">{view}</span>}
        </span>
      </Dropdown>
    </div>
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
