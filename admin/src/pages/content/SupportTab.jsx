import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import { useToast } from "../../components/Toast.jsx";
import { CHANNEL_KINDS, WEEKDAYS, contentErrorText, reasonOk, timeZoneNames } from "../../lib/content.js";

const EMPTY = { phone: "", whatsapp: "", email: "", hours: "", channels: [], openingHours: null };

export default function SupportTab() {
  const client = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: ["admin-support"], queryFn: () => api.getSupportConfig(), retry: false });
  const [form, setForm] = useState(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const zones = useMemo(() => timeZoneNames(), []);
  useEffect(() => { if (query.data) setForm({ ...EMPTY, ...query.data, channels: query.data.channels ?? [] }); }, [query.data]);

  const save = useMutation({
    mutationFn: () => api.saveSupportConfig({ value: { ...form, channels: form.channels.filter((c) => c.value.trim()) }, reason: reason.trim() }),
    onSuccess: (saved) => { setError(""); setReason(""); client.setQueryData(["admin-support"], saved); client.invalidateQueries({ queryKey: ["admin-audit"] }); toast.push({ message: "Support contacts saved." }); },
    onError: (failure) => setError(contentErrorText(failure?.code)),
  });
  if (query.isError) return <p role="alert">We could not load the support contacts.</p>;
  if (!form) return <p>Loading…</p>;

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  const setChannel = (i, patch) => setForm({ ...form, channels: form.channels.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const hours = form.openingHours;
  const setDays = (days) => setForm({ ...form, openingHours: { ...hours, days } });
  const setRow = (i, patch) => setDays(hours.days.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const toggleDay = (i, day) => { const have = hours.days[i].days.map(String); setRow(i, { days: (have.includes(day) ? have.filter((d) => d !== day) : [...have, day]).map(Number).sort() }); };

  return (
    <form className="content-editor" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} aria-label="Support contacts">
      <p className="muted">A blank phone, WhatsApp or email does not hide it on the public site: the site then shows the one set in its deployment settings.</p>
      <div className="settings-grid">
        <div className="setting-group"><label htmlFor="sup-phone">Phone</label><input id="sup-phone" inputMode="tel" placeholder="+254700000000" value={form.phone} onChange={set("phone")} /><span className="muted">International format: + and the country code.</span></div>
        <div className="setting-group"><label htmlFor="sup-wa">WhatsApp</label><input id="sup-wa" inputMode="tel" placeholder="+254700000000" value={form.whatsapp} onChange={set("whatsapp")} /></div>
        <div className="setting-group"><label htmlFor="sup-email">Email</label><input id="sup-email" type="email" value={form.email} onChange={set("email")} /></div>
        <div className="setting-group"><label htmlFor="sup-hours">Opening hours (text shown to people)</label><input id="sup-hours" value={form.hours} maxLength={200} onChange={set("hours")} /></div>
      </div>

      <h3 className="heading-sm">More channels</h3>
      {form.channels.map((c, i) => (
        <div key={i} className="settings-grid" role="group" aria-label={`Channel ${i + 1}`}>
          <div className="setting-group"><label htmlFor={`ch-kind-${i}`}>Type</label>
            <select id={`ch-kind-${i}`} value={c.kind} onChange={(e) => setChannel(i, { kind: e.target.value })}>{CHANNEL_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="setting-group"><label htmlFor={`ch-value-${i}`}>Value</label><input id={`ch-value-${i}`} value={c.value} onChange={(e) => setChannel(i, { value: e.target.value })} /></div>
          <div className="setting-group"><label htmlFor={`ch-label-${i}`}>Label</label><input id={`ch-label-${i}`} value={c.label ?? ""} maxLength={60} onChange={(e) => setChannel(i, { label: e.target.value })} /></div>
          <Button onClick={() => setForm({ ...form, channels: form.channels.filter((_, j) => j !== i) })} aria-label={`Remove channel ${i + 1}`}>Remove</Button>
        </div>
      ))}
      {form.channels.length < 10 ? <Button onClick={() => setForm({ ...form, channels: [...form.channels, { kind: "phone", value: "", label: "" }] })}>Add a channel</Button> : null}

      <h3 className="heading-sm">Opening hours with a time zone</h3>
      {hours ? (
        <>
          <div className="setting-group">
            <label htmlFor="sup-zone">Time zone</label>
            <select id="sup-zone" value={hours.timeZone} onChange={(e) => setForm({ ...form, openingHours: { ...hours, timeZone: e.target.value } })}>
              {!zones.includes(hours.timeZone) ? <option value={hours.timeZone}>{hours.timeZone}</option> : null}
              {zones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
            <span className="muted">The times below are in this zone, wherever the visitor is.</span>
          </div>
          {hours.days.map((d, i) => (
            <fieldset key={i}>
              <legend>Hours row {i + 1}</legend>
              {WEEKDAYS.map(([n, label]) => <label key={n}><input type="checkbox" checked={d.days.map(String).includes(n)} onChange={() => toggleDay(i, n)} /> {label}{" "}</label>)}
              <label>Opens <input type="time" value={d.open} onChange={(e) => setRow(i, { open: e.target.value })} aria-label={`Opens, row ${i + 1}`} /></label>{" "}
              <label>Closes <input type="time" value={d.close} onChange={(e) => setRow(i, { close: e.target.value })} aria-label={`Closes, row ${i + 1}`} /></label>{" "}
              <Button onClick={() => setDays(hours.days.filter((_, j) => j !== i))} aria-label={`Remove hours row ${i + 1}`}>Remove</Button>
            </fieldset>
          ))}
          <Button onClick={() => setDays([...hours.days, { days: [1, 2, 3, 4, 5], open: "09:00", close: "17:00" }])}>Add hours</Button>{" "}
          <Button onClick={() => setForm({ ...form, openingHours: null })}>Remove opening hours</Button>
        </>
      ) : <Button onClick={() => setForm({ ...form, openingHours: { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", days: [{ days: [1, 2, 3, 4, 5], open: "09:00", close: "17:00" }] } })}>Add opening hours</Button>}

      <div className="setting-group">
        <label htmlFor="sup-reason">Reason for this change</label>
        <input id="sup-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Goes in the audit log" />
      </div>
      {error ? <p role="alert" className="admin-login__error">{error}</p> : null}
      <Button type="submit" variant="primary" disabled={save.isPending || !reasonOk(reason)}>{save.isPending ? "Saving" : "Save contacts"}</Button>
    </form>
  );
}
