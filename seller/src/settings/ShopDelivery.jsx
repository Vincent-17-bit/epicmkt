import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@epicmkt/ui";
import * as api from "../api/index.js";
import { errorText } from "../lib/errors.js";
import { FACTS_KEY, useBusinessFacts } from "../lib/useBusinessFacts.js";
import { usePlanFeatures } from "../lib/usePlanFeatures.js";
import { showToast } from "../state/toast.js";
import { Row, Section, Switch } from "./controls.jsx";
import styles from "./settings.module.css";

export function previewLine(offers, shopArea) {
  if (offers) return "This shop delivers.";
  return shopArea ? `No delivery. Pick up from the shop, ${shopArea}.` : "No delivery. Buyers pick up from the shop.";
}

export default function ShopDelivery() {
  const qc = useQueryClient();
  const facts = useBusinessFacts().data;
  const planHasDelivery = usePlanFeatures().delivery;
  const saved = facts?.delivers === true;
  const [offers, setOffers] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { setOffers(saved); setError(null); }, [saved]);
  if (!facts) return null;

  const area = [facts.town, facts.county].filter(Boolean).join(", ");
  const changed = offers !== saved;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.setDelivery({ offers });
      await Promise.all([qc.invalidateQueries({ queryKey: FACTS_KEY }), qc.invalidateQueries({ queryKey: ["shop-preview"] })]);
      showToast("Delivery saved");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="delivery" title="Delivery">
      <Row label="I deliver">
        <Switch checked={offers} onChange={setOffers} label="I deliver" disabled={busy || (!planHasDelivery && !offers)} />
      </Row>
      {!planHasDelivery && <p className={styles.note} role="note">Delivery is not part of your plan{offers ? ", so buyers no longer see it. You can switch it off here." : "."}</p>}
      <div className={styles.preview}>
        <strong>What buyers will read</strong>
        <span role="status" data-testid="delivery-preview">{previewLine(offers, area)}</span>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <Button size="sm" onClick={save} disabled={!changed || busy}>{busy ? "Saving…" : "Save delivery"}</Button>
        {changed && !busy && <button type="button" className={styles.linkBtn} onClick={() => { setOffers(saved); setError(null); }}>Undo changes</button>}
      </div>
    </Section>
  );
}
