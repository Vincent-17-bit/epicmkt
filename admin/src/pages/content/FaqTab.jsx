import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowDown, faArrowUp, faPen, faTrash } from "@fortawesome/free-solid-svg-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import { useToast } from "../../components/Toast.jsx";
import { contentErrorText, reasonOk } from "../../lib/content.js";
import LocalePicker from "./LocalePicker.jsx";

const BLANK = { id: null, groupKey: "", groupTitle: "", question: "", answer: "", linkTo: "", linkLabel: "", published: true };
const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export default function FaqTab({ config }) {
  const client = useQueryClient();
  const toast = useToast();
  const [where, setWhere] = useState({ locale: config.defaultLocale, region: "" });
  const [form, setForm] = useState(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const key = ["admin-faqs", where.locale, where.region];
  const list = useQuery({ queryKey: key, queryFn: () => api.listSiteFaqs(where), retry: false });
  const rows = list.data ?? [];
  const groups = [...new Map(rows.map((r) => [r.group_key, r.group_title])).entries()];

  const run = useMutation({
    mutationFn: (job) => job(),
    onSuccess: (_, __, ctx) => { setError(""); client.invalidateQueries({ queryKey: key }); client.invalidateQueries({ queryKey: ["admin-audit"] }); },
    onError: (failure) => setError(contentErrorText(failure?.code)),
  });
  const guarded = (message, job) => {
    if (!reasonOk(reason)) { setError(contentErrorText("reason_required")); return; }
    run.mutate(async () => { await job(reason.trim()); toast.push({ message }); });
  };

  const move = (index, delta) => {
    const next = [...rows];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    guarded("Order saved.", (why) => api.reorderSiteFaqs({ ids: next.map((r) => r.id), reason: why }));
  };
  const edit = (r) => setForm({ id: r.id, groupKey: r.group_key, groupTitle: r.group_title, question: r.question, answer: r.answer, linkTo: r.link_to ?? "", linkLabel: r.link_label ?? "", published: r.published });
  const saveForm = () => guarded(form.id ? "Question saved." : "Question added.", async (why) => {
    const groupKey = form.groupKey || slug(form.groupTitle);
    await api.saveSiteFaq({ ...form, ...where, groupKey, linkTo: form.linkTo.trim() || null, linkLabel: form.linkLabel.trim() || null, reason: why });
    setForm(null);
  });
  const set = (field) => (event) => setForm({ ...form, [field]: event.target.type === "checkbox" ? event.target.checked : event.target.value });

  return (
    <div className="content-editor">
      <LocalePicker config={config} locale={where.locale} region={where.region} onChange={(w) => { setWhere(w); setForm(null); }} idPrefix="faq" />
      <div className="setting-group">
        <label htmlFor="faq-reason">Reason for changes</label>
        <input id="faq-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Goes in the audit log" />
      </div>
      {error ? <p role="alert" className="admin-login__error">{error}</p> : null}
      {list.isError ? <p role="alert">We could not load the questions.</p> : null}
      {rows.length === 0 && list.data ? <p className="muted">No questions in this language and region yet. The page shows the {config.defaultLocale} questions until you add some.</p> : null}
      <ol aria-label="Questions" className="content-list">
        {rows.map((r, i) => (
          <li key={r.id} className="content-list__row">
            <div className="content-list__text">
              <strong>{r.question}</strong>
              <span className="content-list__answer">{r.answer}</span>
              <span className="content-list__meta">{r.group_title}{r.published ? "" : " · hidden"}</span>
            </div>
            <div className="content-list__actions">
              <Button size="sm" onClick={() => move(i, -1)} disabled={i === 0 || run.isPending} aria-label={`Move up: ${r.question}`} title="Move up"><FontAwesomeIcon icon={faArrowUp} /></Button>
              <Button size="sm" onClick={() => move(i, 1)} disabled={i === rows.length - 1 || run.isPending} aria-label={`Move down: ${r.question}`} title="Move down"><FontAwesomeIcon icon={faArrowDown} /></Button>
              <Button size="sm" onClick={() => edit(r)} aria-label={`Edit: ${r.question}`} title="Edit"><FontAwesomeIcon icon={faPen} /></Button>
              <Button size="sm" onClick={() => guarded("Question deleted.", (why) => api.deleteSiteFaq({ id: r.id, reason: why }))} disabled={run.isPending} aria-label={`Delete: ${r.question}`} title="Delete"><FontAwesomeIcon icon={faTrash} /></Button>
            </div>
          </li>
        ))}
      </ol>
      {form ? (
        <form className="content-editor" onSubmit={(e) => { e.preventDefault(); saveForm(); }} aria-label={form.id ? "Edit question" : "New question"}>
          <div className="setting-group">
            <label htmlFor="faq-group">Group</label>
            <select id="faq-group" value={form.groupKey} onChange={(e) => setForm({ ...form, groupKey: e.target.value, groupTitle: groups.find(([k]) => k === e.target.value)?.[1] ?? "" })}>
              <option value="">New group…</option>
              {groups.map(([k, title]) => <option key={k} value={k}>{title}</option>)}
            </select>
            {form.groupKey === "" ? <input aria-label="New group name" value={form.groupTitle} onChange={set("groupTitle")} placeholder="Group name" /> : null}
          </div>
          <div className="setting-group"><label htmlFor="faq-q">Question</label><input id="faq-q" value={form.question} maxLength={300} onChange={set("question")} /></div>
          <div className="setting-group"><label htmlFor="faq-a">Answer</label><textarea id="faq-a" rows={4} value={form.answer} maxLength={3000} onChange={set("answer")} /></div>
          <div className="setting-group"><label htmlFor="faq-link">Link address (optional)</label><input id="faq-link" value={form.linkTo} placeholder="/contact or https://…" onChange={set("linkTo")} /></div>
          <div className="setting-group"><label htmlFor="faq-link-label">Link label</label><input id="faq-link-label" value={form.linkLabel} onChange={set("linkLabel")} /></div>
          <label><input type="checkbox" checked={form.published} onChange={set("published")} /> Shown on the page</label>{" "}
          <Button type="submit" variant="primary" disabled={run.isPending || !form.question.trim() || !form.answer.trim() || !(form.groupKey || form.groupTitle.trim())}>Save question</Button>{" "}
          <Button onClick={() => setForm(null)}>Cancel</Button>
        </form>
      ) : <Button variant="primary" onClick={() => setForm({ ...BLANK })}>Add a question</Button>}
    </div>
  );
}
