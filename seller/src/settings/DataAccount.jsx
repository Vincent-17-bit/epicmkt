import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@epicmkt/ui";
import * as api from "../api/index.js";
import { useBusinessFacts, FACTS_KEY } from "../lib/useBusinessFacts.js";
import { showToast } from "../state/toast.js";
import Dialog from "../components/Dialog.jsx";
import { Row, Section } from "./controls.jsx";
import styles from "./settings.module.css";

export default function DataAccount() {
  const qc = useQueryClient();
  const facts = useBusinessFacts().data;
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: FACTS_KEY }), qc.invalidateQueries({ queryKey: ["subscription"] })]);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  if (!facts) return null;
  const b = facts;
  const status = b.status;

  const download = async () => {
    setBusy(true);
    try {
      const data = await api.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `epicmkt-export-${b.seller_id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Your data is downloading");
    } catch (err) {
      showToast(err?.code === "rate_limited" ? "You can download your data a few times an hour. Try again later." : "We could not prepare your data. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const cancelRequest = async () => {
    setBusy(true);
    try {
      await api.cancelDeletion();
      await refresh();
      showToast("Deletion request cancelled. Your listing is back.");
    } catch {
      showToast("We could not cancel the request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const pause = async (on) => {
    setBusy(true);
    try {
      await api.pauseListing(on);
      await refresh();
      showToast(on ? "Listing paused" : "Listing is live again");
    } catch {
      showToast("We could not change your listing. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="data" title="Data and account">
      <Row label="Download my data">
        <Button size="sm" variant="secondary" onClick={download} disabled={busy}>Download my data</Button>
      </Row>
      <Row label="Pause listing" hint={status === "paused" ? "Hidden from customers." : undefined}>
        {status === "paused" ? <Button size="sm" onClick={() => pause(false)} disabled={busy}>Resume listing</Button> : <Button size="sm" variant="secondary" onClick={() => pause(true)} disabled={busy || status !== "live"}>Pause listing</Button>}
      </Row>
      {status === "deletion_requested" ? (
        <Row label="Delete account" hint="Requested. Your listing is hidden while the team reviews it. You will get a message with the answer. If nobody answers within 14 days, the account is deleted.">
          <Button size="sm" onClick={cancelRequest} disabled={busy}>Cancel deletion request</Button>
        </Row>
      ) : (
        <Row label="Delete account" hint="You send a request. Your listing is hidden right away and you can cancel until the team answers.">
          <Button size="sm" variant="secondary" className={styles.dangerBtn} onClick={() => setDel(true)}>Request deletion</Button>
        </Row>
      )}
      <DeleteDialog open={del} onClose={() => setDel(false)} name={b.name} onDone={async () => { setDel(false); await refresh(); showToast("Deletion requested. Your listing is hidden."); }} />
    </Section>
  );
}

function DeleteDialog({ open, onClose, name, onDone }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const match = typed.trim().toLowerCase() === name.trim().toLowerCase();
  const go = async (e) => {
    e.preventDefault();
    if (!match) return;
    setBusy(true);
    setError(null);
    try {
      await api.requestDeletion(typed.trim());
      onDone();
    } catch (err) {
      setError(err.code === "name_mismatch" ? "That does not match your business name." : err.code === "already_requested" ? "You already asked to delete this account." : "We could not send your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Request account deletion?">
      <form onSubmit={go} className={styles.stack} noValidate>
        <p className={styles.muted}>Your listing is hidden right away. The team reviews the request and tells you the answer. You can cancel until then. To confirm, type your business name: <strong>{name}</strong></p>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor="delete-name">Business name</label>
          <input id="delete-name" className={styles.input} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" aria-invalid={error ? "true" : undefined} aria-describedby={error ? "delete-name-e" : undefined} />
          {error && <p id="delete-name-e" className={styles.error} role="alert">{error}</p>}
        </div>
        <div className={styles.actions}>
          <Button type="submit" disabled={!match || busy}>{busy ? "Sending…" : "Request deletion"}</Button>
          <Button variant="secondary" onClick={onClose}>Keep my account</Button>
        </div>
      </form>
    </Dialog>
  );
}
