import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import LoadError from "../../components/LoadError.jsx";

export const OFFICIAL_ERRORS = {
  business_not_found: "That store no longer exists.",
  nothing_selected: "Choose All products, or add at least one brand.",
  invalid_brand: "A brand can be up to 80 characters.",
  too_many_brands: "A store can have up to 40 brands. Choose All products instead.",
  invalid_note: "The note can be up to 300 characters.",
  forbidden: "Only an owner or reviewer can change official stores."
};
const message = (e) => OFFICIAL_ERRORS[e?.code ?? e?.message] ?? "Could not save. Try again.";
const split = (text) => String(text).split(/[,\n]/).map((b) => b.trim()).filter(Boolean);

/** Stores that are the official seller of their brand. Their product cards show an "Official store" label: for every product, or only for chosen brands. */
export default function OfficialStoresPage() {
  const uid = useId();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-official-stores"], queryFn: () => api.listOfficialStores() });
  const [notice, setNotice] = useState(null);
  const done = (text) => { setNotice({ ok: true, text }); qc.invalidateQueries({ queryKey: ["admin-official-stores"] }); };
  const fail = (e) => setNotice({ ok: false, text: message(e) });

  const save = useMutation({ mutationFn: ({ id, fields }) => api.setOfficialStore(id, fields), onSuccess: (_, v) => done(v.added ? "Store is now official." : "Saved."), onError: fail });
  const remove = useMutation({ mutationFn: (id) => api.removeOfficialStore(id), onSuccess: () => done("Label removed."), onError: fail });
  const busy = save.isPending || remove.isPending;

  return (
    <section className="panel" aria-labelledby={`${uid}-t`}>
      <div className="panel__header"><h1 className="heading-sm" id={`${uid}-t`}>Official stores</h1></div>
      <p className="muted">An official store shows an “Official store” label on its product cards. Make a store official for all of its products, or only for the brands it officially sells. Shoppers see the change within a few minutes.</p>

      <AddStore busy={busy} onAdd={(id, fields) => save.mutate({ id, fields, added: true })} />
      <p role="status" className={notice?.ok ? "muted" : "error-text"}>{notice?.text}</p>

      {q.isError ? <LoadError onRetry={() => q.refetch()} /> : null}
      {q.isPending ? <p className="muted" role="status">Loading…</p> : null}
      {q.data && q.data.length === 0 ? <p className="muted">No official stores yet.</p> : null}
      {q.data && q.data.length > 0 ? (
        <div className="table-shell">
          <table>
            <caption className="sr-only">Official stores</caption>
            <thead><tr><th scope="col">Store</th><th scope="col">Official for</th><th scope="col">Brands</th><th scope="col">Note</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {q.data.map((s) => <Row key={s.businessId} store={s} busy={busy} onSave={(fields) => save.mutate({ id: s.businessId, fields })} onRemove={() => remove.mutate(s.businessId)} />)}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

const choice = { display: "inline-flex", alignItems: "center", gap: "0.4rem", whiteSpace: "nowrap" };
const wide = { width: "100%", minWidth: "10rem", boxSizing: "border-box" };

/** Choose how: all products, or only some brands. */
function Mode({ name, all, setAll, label }) {
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, display: "flex", flexWrap: "wrap", gap: "0.25rem 1rem", minWidth: 0 }}>
      <legend className="sr-only">{label}</legend>
      <label style={choice}><input type="radio" name={name} checked={all} onChange={() => setAll(true)} /> All products</label>
      <label style={choice}><input type="radio" name={name} checked={!all} onChange={() => setAll(false)} /> Only some brands</label>
    </fieldset>
  );
}

function AddStore({ onAdd, busy }) {
  const uid = useId();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState(null);
  const [all, setAll] = useState(true);
  const [brands, setBrands] = useState("");
  const [note, setNote] = useState("");
  const term = search.trim();
  const found = useQuery({
    queryKey: ["admin-official-find", term],
    queryFn: () => api.listBusinesses({ search: term, pageSize: 8 }),
    enabled: term.length >= 2 && !picked
  });
  const list = split(brands);
  const ready = picked && (all || list.length > 0);
  const submit = (e) => {
    e.preventDefault();
    if (!ready) return;
    onAdd(picked.id, { all, brands: all ? [] : list, note: note.trim() || null });
    setPicked(null); setSearch(""); setBrands(""); setNote(""); setAll(true);
  };
  return (
    <form className="kit-row" onSubmit={submit} aria-label="Make a store official">
      {picked ? (
        <p className="field">Store<span><strong>{picked.name}</strong>{picked.town ? `, ${picked.town}` : ""} <Button size="sm" onClick={() => setPicked(null)}>Change</Button></span></p>
      ) : (
        <div className="field">
          <label htmlFor={`${uid}-s`}>Find a store</label>
          <input id={`${uid}-s`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Store name" autoComplete="off" />
          {found.data?.rows?.length ? (
            <ul aria-label="Matching stores" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {found.data.rows.map((b) => <li key={b.id}><button type="button" className="link-button" onClick={() => setPicked({ id: b.id, name: b.name, town: b.town })}>{b.name}{b.town ? `, ${b.town}` : ""}</button></li>)}
            </ul>
          ) : null}
          {found.data && found.data.rows.length === 0 ? <span className="muted">No store found.</span> : null}
        </div>
      )}
      <Mode name={`${uid}-m`} all={all} setAll={setAll} label="Official for" />
      {all ? null : (
        <label className="field">Brands (separate with commas)
          <input value={brands} onChange={(e) => setBrands(e.target.value)} placeholder="Nike, Adidas" />
        </label>
      )}
      <label className="field">Note (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="For example: authorised dealer, letter seen" />
      </label>
      <Button type="submit" variant="primary" disabled={busy || !ready}>Make official</Button>
    </form>
  );
}

function Row({ store, onSave, onRemove, busy }) {
  const uid = useId();
  const [all, setAll] = useState(store.all);
  const [brands, setBrands] = useState(store.brands.join(", "));
  const [note, setNote] = useState(store.note ?? "");
  const list = split(brands);
  const same = (a, b) => a.length === b.length && a.every((x, i) => x.toLowerCase() === b[i].toLowerCase());
  const changed = all !== store.all || (!all && !same([...list].sort((a, b) => a.localeCompare(b)), store.brands)) || note.trim() !== (store.note ?? "");
  const valid = all || list.length > 0;
  return (
    <tr>
      <td>{store.name}{store.town ? <span className="muted">, {store.town}</span> : null}</td>
      <td><Mode name={`${uid}-m`} all={all} setAll={setAll} label={`Official for, ${store.name}`} /></td>
      <td>{all ? <span className="muted">Every product</span> : <input style={wide} aria-label={`Brands of ${store.name}`} value={brands} onChange={(e) => setBrands(e.target.value)} placeholder="Nike, Adidas" />}</td>
      <td><input style={wide} aria-label={`Note for ${store.name}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></td>
      <td>
        <Button size="sm" disabled={!changed || !valid || busy} onClick={() => onSave({ all, brands: all ? [] : list, note: note.trim() || null })}>Save</Button>{" "}
        <Button size="sm" disabled={busy} onClick={onRemove}>Remove<span className="sr-only"> {store.name}</span></Button>
      </td>
    </tr>
  );
}
