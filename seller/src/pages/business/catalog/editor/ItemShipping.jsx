import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@epicmkt/ui";
import { overseasInfo } from "@epicmkt/shared";
import * as api from "../../../../api/index.js";
import { errorText } from "../../../../lib/errors.js";
import { showToast } from "../../../../state/toast.js";
import CountryPicker from "../../../../settings/CountryPicker.jsx";
import editorStyles from "./editor.module.css";
import settingsStyles from "../../../../settings/settings.module.css";

const EMPTY = { localOnly: false, blocked: [] };

// Where this item may go. Saved on its own, so it works the moment the item exists: Kenya only (a food, a medicine, anything not allowed abroad)
// or a list of countries to leave out. The shop's overseas list is in Settings, Overseas shipping.
export default function ItemShipping() {
  const { itemId } = useParams();
  const qc = useQueryClient();
  const shop = useQuery({ queryKey: ["shipping"], queryFn: api.getShipping, staleTime: 30000 });
  const item = useQuery({ queryKey: ["item-shipping", itemId], queryFn: () => api.getItemShipping(itemId), enabled: Boolean(itemId), staleTime: 30000 });
  const saved = item.data ?? EMPTY;
  const [value, setValue] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { setValue({ ...EMPTY, ...saved }); setError(null); }, [item.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const info = overseasInfo({ overseas: shop.data });
  if (!itemId) return <p className={editorStyles.hint}>Save the item first, then you can say where it may be shipped.</p>;
  if (shop.isPending || item.isPending) return null;
  if (!info.ships && !saved.localOnly && saved.blocked.length === 0) {
    return <p className={editorStyles.hint}>You do not ship overseas, so buyers outside Kenya do not see this item as shippable. To start, switch it on in Settings, Overseas shipping.</p>;
  }
  const changed = JSON.stringify(value) !== JSON.stringify({ ...EMPTY, ...saved });
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.setItemShipping(itemId, value);
      await qc.invalidateQueries({ queryKey: ["item-shipping", itemId] });
      showToast("Shipping saved");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-area="shipping">
      <p className={editorStyles.hint}>Some goods are not allowed in other countries, such as Kensalt. Mark it Kenya only, or leave out the countries where it is not allowed. Buyers there read "Not available in" and the country, and can still message you.</p>
      <label className={settingsStyles.countryOption}>
        <input type="checkbox" checked={value.localOnly} onChange={(e) => setValue((v) => ({ ...v, localOnly: e.target.checked }))} disabled={busy} />
        <span>Kenya only. Do not ship this item overseas.</span>
      </label>
      {!value.localOnly && info.ships && (
        <CountryPicker legend="Do not ship this item to" value={value.blocked} only={info.countries} onChange={(blocked) => setValue((v) => ({ ...v, blocked }))} disabled={busy} />
      )}
      {error && <p className={settingsStyles.error} role="alert">{error}</p>}
      <div className={settingsStyles.actions}>
        <Button size="sm" onClick={save} disabled={!changed || busy}>{busy ? "Saving…" : "Save shipping"}</Button>
      </div>
    </div>
  );
}
