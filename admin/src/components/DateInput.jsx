import { formatBusinessDate } from "../lib/time.js";

// The browser's own date picker writes dates the device's way, so the chosen day is repeated underneath the way the lists write it.
export default function DateInput({ value, ...props }) {
  return (
    <>
      <input type="date" value={value} {...props} />
      {value ? <span className="date-hint" aria-hidden="true">{formatBusinessDate(value)}</span> : null}
    </>
  );
}
