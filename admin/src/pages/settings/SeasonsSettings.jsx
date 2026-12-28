import { useEffect, useState } from "react";
import DateInput from "../../components/DateInput.jsx";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { checkSeason } from "@epicmkt/shared";
import { api } from "../../api/index.js";
import { ACTION_TEXT } from "../../api/errors.js";
import Button from "../../components/Button.jsx";
import LoadError from "../../components/LoadError.jsx";
import { useToast } from "../../components/Toast.jsx";
import { friendlyError } from "../../lib/businessDetail.js";

const fieldsOf = (s) => ({ id: s.id, name: s.name, headline: s.headline, subline: s.subline, startsOn: s.startsOn, endsOn: s.endsOn, enabled: s.enabled });
const same = (a, b) => Object.keys(a).every((k) => a[k] === b[k]);

function SeasonCard({ season, saving, onSave, onEnd }) {
  const [form, setForm] = useState(fieldsOf(season));
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setForm(fieldsOf(season)), [season]);
  const problem = checkSeason(form);
  const changed = !same(form, fieldsOf(season));
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const status = season.live ? "Live now" : season.enabled ? "On, waiting for its dates" : "Off";
  return (
    <form className="season-card" data-live={season.live ? "" : undefined} aria-label={season.name} onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
      <div className="season-card__head">
        <h3 className="heading-sm">{season.name}</h3>
        <span className="season-card__status" data-state={season.live ? "live" : season.enabled ? "wait" : "off"}>{status}</span>
      </div>
      <label className="season-card__switch">
        <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
        <span>Switch this season on</span>
      </label>
      <p className="muted season-card__auto">It starts and ends by itself on its dates.</p>
      <div className="season-card__grid">
        <label>First day<DateInput value={form.startsOn} onChange={set("startsOn")} /></label>
        <label>Last day<DateInput value={form.endsOn} onChange={set("endsOn")} /></label>
      </div>
      <label>Name<input type="text" maxLength={60} value={form.name} onChange={set("name")} /></label>
      <label>Headline<input type="text" maxLength={80} value={form.headline} onChange={set("headline")} /></label>
      <label>Line under it<textarea rows={2} maxLength={200} value={form.subline} onChange={set("subline")} /></label>
      <div className="season-card__foot">
        <span className="muted">{season.tied} {season.tied === 1 ? "item" : "items"} tied by shops</span>
        <Button type="submit" variant="primary" disabled={!changed || Boolean(problem) || saving}>{saving ? "Saving" : "Save"}</Button>
      </div>
      {season.enabled ? (
        confirming ? (
          <div className="season-card__end" role="group" aria-label={`End ${season.name}`}>
            <p>End {season.name} now? Buyers see the normal site within a minute, and the {season.tied} tied {season.tied === 1 ? "item loses its tick and gift" : "items lose their ticks and gifts"}. Dates stay saved, so you can switch it on again.</p>
            <Button type="button" variant="primary" disabled={saving} onClick={() => { setConfirming(false); onEnd(season); }}>Yes, end it now</Button>
            <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>Keep it</Button>
          </div>
        ) : (
          <Button type="button" variant="secondary" onClick={() => setConfirming(true)}>{season.live ? "End this season now" : "Cancel this scheduled season"}</Button>
        )
      ) : null}
      {problem ? <p className="muted" role="status">{ACTION_TEXT[problem]}</p> : null}
    </form>
  );
}

/** Settings > Seasons: switch a season on for a date range, edit its words, or put the whole site back to normal. */
export default function SeasonsSettings() {
  const client = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState("");
  const query = useQuery({ queryKey: ["admin-seasons"], queryFn: () => api.getSeasons(), retry: false });
  const done = (message) => (list) => {
    setError("");
    client.setQueryData(["admin-seasons"], list);
    client.invalidateQueries({ queryKey: ["admin-audit"] });
    toast.push({ message });
  };
  const fail = (failure) => setError(ACTION_TEXT[failure?.code] ?? friendlyError(failure, "We could not save the season. Try again."));
  const save = useMutation({ mutationFn: (s) => api.saveSeason(s, `Season ${s.name} ${s.enabled ? "switched on or updated" : "updated"}`), onSuccess: done("Season saved."), onError: fail });
  const end = useMutation({ mutationFn: (s) => api.saveSeason({ ...fieldsOf(s), enabled: false }, `Season ${s.name} ended early`), onSuccess: done("Season ended. The site is back to normal."), onError: fail });
  const revert = useMutation({ mutationFn: () => api.seasonsDefault("Back to the normal site"), onSuccess: done("The site is back to normal."), onError: fail });

  if (query.isError) return <section className="panel"><LoadError what="the seasons" error={query.error} onRetry={query.refetch} /></section>;
  if (!query.data) return <section className="panel"><p>Loading…</p></section>;
  const anyOn = query.data.some((s) => s.enabled);

  return (
    <section className="panel seasons-set" aria-label="Seasons">
      <div className="panel__header">
        <h2 className="heading-sm">Seasons</h2>
        <Button type="button" variant="secondary" disabled={!anyOn || revert.isPending} onClick={() => revert.mutate()}>{revert.isPending ? "Reverting" : "Back to the normal site"}</Button>
      </div>
      {error ? <p role="alert" className="admin-login__error">{error}</p> : null}
      <p className="muted">Switch a season on and it starts on its first day and ends after its last day, by itself. You can schedule the next one ahead, as long as the dates do not overlap. Shops tie items and free gifts to it (each with their own start and end day), and buyers see the season layer. When the last day passes, or you go back to normal, the layer and every tie disappear and the site is as it was.</p>
      <div className="seasons-set__list">
        {query.data.map((s) => <SeasonCard key={s.id} season={s} saving={save.isPending && save.variables?.id === s.id} onSave={(form) => save.mutate(form)} onEnd={(s) => end.mutate(s)} />)}
      </div>
    </section>
  );
}
