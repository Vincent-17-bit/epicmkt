import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/index.js";
import ConfirmDialog from "./ConfirmDialog.jsx";
import { useToast } from "./Toast.jsx";
import { friendlyError } from "../lib/businessDetail.js";

const days = (n) => `${n} day${n === 1 ? "" : "s"}`;

/** Sets how many days one business stays visible after its paid date. `business` needs id, name, grace_days and grace_default. */
export default function GraceDialog({ business, onClose }) {
  const client = useQueryClient();
  const toast = useToast();
  const [value, setValue] = useState(business.grace_days ?? "");
  const [error, setError] = useState("");
  const text = String(value);
  const fallback = business.grace_default ?? 1;

  const save = useMutation({
    mutationFn: (reason) => api.setBusinessGrace({ id: business.id, days: text === "" ? null : Number(text), reason }),
    onSuccess: () => {
      toast.push({ message: "Grace period updated." });
      for (const key of [["admin-business", business.id], ["admin-business-activity", business.id], ["business-table"], ["admin-counts"], ["admin-expiry-radar"]]) client.invalidateQueries({ queryKey: key });
      onClose();
    },
    onError: (failure) => setError(failure?.message && failure.message !== failure.code ? failure.message : friendlyError(failure)),
  });

  return (
    <ConfirmDialog
      title={`Grace period for ${business.name}`}
      summary="After the paid date the shop stays visible for this many days. Then it is hidden from customers until a payment is confirmed."
      confirmLabel="Save grace period"
      valid={text === "" || (/^\d+$/.test(text) && Number(text) <= 90)}
      busy={save.isPending}
      error={error}
      onCancel={onClose}
      onConfirm={(reason) => { setError(""); save.mutate(reason); }}
    >
      <label className="field">
        Days of grace (0 to 90)
        <input type="number" min="0" max="90" step="1" inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} />
      </label>
      <p className="muted">Leave empty to use the default of {days(fallback)}.</p>
    </ConfirmDialog>
  );
}
