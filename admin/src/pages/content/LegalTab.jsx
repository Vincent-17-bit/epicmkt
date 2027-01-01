import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { MarkdownBlocks, keyPointOf, parseBlocks } from "@epicmkt/ui";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import { useToast } from "../../components/Toast.jsx";
import { contentErrorText, linesToList, listToLines, reasonOk } from "../../lib/content.js";
import LocalePicker from "./LocalePicker.jsx";

const KEYS = [["terms", "Terms of Service"], ["privacy", "Privacy Policy"]];

export default function LegalTab({ config }) {
  const client = useQueryClient();
  const toast = useToast();
  const [key, setKey] = useState("terms");
  const [where, setWhere] = useState({ locale: config.defaultLocale, region: "" });
  const [form, setForm] = useState({ title: "", body: "", points: "" });
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const list = useQuery({ queryKey: ["admin-legal", key], queryFn: () => api.listLegalVersions({ key }), retry: false });
  const versions = list.data ?? [];
  const mine = versions.filter((v) => v.locale === where.locale && v.region === where.region);
  const newest = mine[0] ?? null;
  const fallback = !newest ? versions.find((v) => v.locale === config.defaultLocale && v.region === "") ?? null : null;

  const load = async (id, message = "") => {
    const row = await api.getLegalVersion(id);
    setForm({ title: row.title, body: row.body, points: listToLines(row.key_points) });
    setNote(message);
  };
  useEffect(() => {
    const source = newest ?? fallback;
    if (!list.data) return;
    if (source) load(source.id, newest ? "" : `No text in this language or region yet. Started from the ${config.defaultLocale} text: translate it, then save.`).catch(() => {});
    else { setForm({ title: "", body: "", points: "" }); setNote("There is no text yet. Write it, then save."); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, where.locale, where.region, list.data]);

  const save = useMutation({
    mutationFn: () => api.saveLegalVersion({ key, ...where, title: form.title, body: form.body, keyPoints: linesToList(form.points), reason: reason.trim() }),
    onSuccess: ({ version }) => {
      setError(""); setReason("");
      client.invalidateQueries({ queryKey: ["admin-legal", key] });
      client.invalidateQueries({ queryKey: ["admin-audit"] });
      toast.push({ message: `Saved as version ${version}. Earlier versions are kept.` });
    },
    onError: (failure) => setError(contentErrorText(failure?.code)),
  });

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  return (
    <div className="content-editor">
      <div className="settings-grid">
        <div className="setting-group">
          <label htmlFor="legal-key">Document</label>
          <select id="legal-key" value={key} onChange={(e) => setKey(e.target.value)}>{KEYS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        </div>
      </div>
      <LocalePicker config={config} locale={where.locale} region={where.region} onChange={setWhere} idPrefix="legal" />
      {note ? <p className="muted" role="status">{note}</p> : null}
      <div className="content-view" role="group" aria-label="Editor view">
        <Button size="sm" variant={preview ? "secondary" : "primary"} aria-pressed={!preview} onClick={() => setPreview(false)}>Write</Button>
        <Button size="sm" variant={preview ? "primary" : "secondary"} aria-pressed={preview} onClick={() => setPreview(true)}>Preview</Button>
      </div>
      {preview ? (
        <article className="content-preview" aria-label="Preview">
          <h3>{form.title}</h3>
          <ul>{linesToList(form.points).map((line) => { const p = keyPointOf(line); return <li key={line}><strong>{p.title}</strong> {p.text}</li>; })}</ul>
          <MarkdownBlocks LinkComponent={Link} blocks={parseBlocks(form.body)} />
        </article>
      ) : (
        <>
          <div className="setting-group">
            <label htmlFor="legal-title">Title</label>
            <input id="legal-title" value={form.title} maxLength={120} onChange={set("title")} />
          </div>
          <div className="setting-group">
            <label htmlFor="legal-points">Key points (one per line, shown above the text)</label>
            <textarea id="legal-points" rows={4} value={form.points} onChange={set("points")} />
          </div>
          <div className="setting-group">
            <label htmlFor="legal-body">Text</label>
            <textarea id="legal-body" rows={16} value={form.body} onChange={set("body")} />
            <span className="muted">Use ## for a section heading, - for a list, **bold**, and [label](/page) for a link.</span>
          </div>
        </>
      )}
      <div className="setting-group">
        <label htmlFor="legal-reason">Reason for this change</label>
        <input id="legal-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Goes in the audit log" />
      </div>
      {error ? <p role="alert" className="admin-login__error">{error}</p> : null}
      <Button variant="primary" disabled={save.isPending || !reasonOk(reason) || !form.title.trim() || !form.body.trim()} onClick={() => save.mutate()}>
        {save.isPending ? "Saving" : "Save as a new version"}
      </Button>
      <p className="muted">A saved version is never edited or removed. Sellers who accepted an earlier version can still be shown exactly what they accepted.</p>

      <h3 className="heading-sm">Versions</h3>
      {versions.length === 0 ? <p className="muted">No versions yet.</p> : (
        <ul aria-label="Versions">
          {versions.map((v) => (
            <li key={v.id}>
              <strong>{v.version}</strong> · {v.locale}{v.region ? ` · ${v.region}` : " · everywhere"} · {v.title}{" "}
              <Button size="sm" onClick={() => { setWhere({ locale: v.locale, region: v.region }); load(v.id, `Loaded version ${v.version}. Saving creates a new version from it.`); }} aria-label={`Load version ${v.version} (${v.locale}${v.region ? ` ${v.region}` : ""})`}>Load</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
