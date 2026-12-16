import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCoins } from "@fortawesome/free-solid-svg-icons";
import { moneyIn } from "@epicmkt/shared";
import { setAdminView, useAdminView, useKesPerUsd, useRateIsLive } from "../lib/displayCurrency.js";

const CHOICES = [
  { id: "own", label: "As saved", hint: "Each shop in its own currency" },
  { id: "KES", label: "KES", hint: "Everything in Kenya shillings" },
  { id: "USD", label: "$", hint: "Everything in US dollars" }
];

const rateText = (rate) => moneyIn(rate, "KES").replace("KES ", "1 USD = KES ");

/**
 * Header switch for how the admin reads money: each shop's own currency as saved, all in KES, or all in USD. Display only.
 * `confirmLeave` is asked before a switch, because a switch redraws the page and clears anything typed and not yet saved.
 */
export default function CurrencyChip({ confirmLeave = () => true }) {
  const view = useAdminView();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  const choose = (id) => {
    if (id === view) return;
    if (!confirmLeave()) return;
    setAdminView(id);
  };
  const next = CHOICES[(CHOICES.findIndex((c) => c.id === view) + 1) % CHOICES.length];
  const current = CHOICES.find((c) => c.id === view);
  return (
    <>
    <button type="button" className="admin-currency-cycle" data-testid="currency-cycle" onClick={() => choose(next.id)} aria-label={`Amounts shown: ${current.hint}. Press to change to: ${next.hint}`}>
      <FontAwesomeIcon icon={faCoins} aria-hidden="true" /> {current.id === "own" ? "Saved" : current.label}
    </button>
    <div className="admin-currency" role="group" aria-label="Show amounts in" title={`${rateText(rate)}${live ? "" : " (estimate: today's rate could not be read)"}. This only changes how amounts are shown.`} data-testid="currency-chip">
      <FontAwesomeIcon icon={faCoins} className="admin-currency__icon" aria-hidden="true" />
      {CHOICES.map((c) => (
        <button key={c.id} type="button" className={c.id === view ? "is-on" : undefined} aria-pressed={c.id === view} title={c.hint} onClick={() => choose(c.id)}>
          {c.id === "own" ? (
            <>
              <span className="admin-currency__long" aria-hidden="true">As saved</span>
              <span className="admin-currency__short" aria-hidden="true">Saved</span>
              <span className="sr-only">As saved</span>
            </>
          ) : (
            c.label
          )}
          {c.id === "USD" && <span className="sr-only"> US dollars</span>}
        </button>
      ))}
    </div>
    </>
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
      Showing amounts in {view}, converted at {rateText(rate)}
      {live ? "" : " (an estimate: today's rate could not be read)"}. Stored prices and payments do not change; payments are made in KES.{" "}
      <button type="button" onClick={() => setAdminView("own")}>Show each shop as saved</button>
    </p>
  );
}
