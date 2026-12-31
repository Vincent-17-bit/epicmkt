import { useState } from "react";
import { FLASH_MAX_DAYS, FLASH_MAX_MS } from "@epicmkt/shared";
import Button from "../components/Button.jsx";
import Modal from "../components/Modal.jsx";
import { stamp } from "../lib/time.js";

const DAY = 86_400_000;
const noop = () => {};

// Adds whole days to the current end. The last choice is cut short at the limit, counted from the start.
export function extensionChoices(sale) {
  const end = Date.parse(sale.endsAt);
  const latest = Date.parse(sale.startsAt) + FLASH_MAX_MS;
  const room = Math.ceil((latest - end) / DAY);
  return Array.from({ length: Math.max(0, room) }, (_, index) => {
    const days = index + 1;
    const until = Math.min(end + days * DAY, latest);
    return { days, endsAt: new Date(until).toISOString() };
  });
}

export default function ExtendSaleDialog({ sale, busy = false, error, onExtend, onCancel }) {
  const choices = extensionChoices(sale);
  const [days, setDays] = useState(1);
  const chosen = choices.find((choice) => choice.days === days);

  const submit = (event) => {
    event.preventDefault();
    if (chosen && !busy) onExtend(chosen.endsAt);
  };

  return (
    <Modal title="Extend flash sale" onClose={busy ? noop : onCancel}>
      <form className="modal__form" onSubmit={submit}>
        <p className="modal__summary">{sale.itemName} at {sale.businessName}. Ends {stamp(sale.endsAt)}.</p>
        {chosen ? (
          <>
            <label className="field">
              Days to add
              <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
                {choices.map((choice) => <option key={choice.days} value={choice.days}>{choice.days === 1 ? "1 day" : `${choice.days} days`}</option>)}
              </select>
            </label>
            <p className="modal__summary">New end: <strong>{stamp(chosen.endsAt)}</strong></p>
          </>
        ) : (
          <p className="modal__summary">This sale already runs for the full {FLASH_MAX_DAYS} days.</p>
        )}
        {error ? <p className="modal__error" role="alert">{error}</p> : null}
        <div className="modal__footer">
          <Button onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!chosen || busy}>{busy ? "Working" : "Extend"}</Button>
        </div>
      </form>
    </Modal>
  );
}
