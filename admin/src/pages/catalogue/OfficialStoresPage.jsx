import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import LoadError from "../../components/LoadError.jsx";
import "../../styles/pages/official-stores.css";

export const OFFICIAL_ERRORS = {
  business_not_found: "That store no longer exists.",
  nothing_selected: "Choose All products, or at least one brand or product.",
  invalid_brand: "A brand can be up to 80 characters.",
  too_many_brands: "A store can have up to 40 brands. Choose All products instead.",
  invalid_item: "One of the chosen products no longer belongs to this store. Open the store again.",
  too_many_items: "A store can have up to 500 chosen products. Choose brands or All products instead.",
  invalid_note: "The note can be up to 300 characters.",
  forbidden: "Only an owner or reviewer can change official stores."
};
const message = (e) => OFFICIAL_ERRORS[e?.code ?? e?.message] ?? "Could not save. Try again.";
const key = (brand) => String(brand ?? "").trim().toLowerCase();
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const summary = (store) => {
  if (store.all) return "All products";
  const parts = [];
  if (store.brands.length) parts.push(`${count(store.brands.length, "brand")}: ${store.brands.join(", ")}`);
  if (store.items?.length) parts.push(count(store.items.length, "chosen product"));
  return parts.join(" · ");
};

/** Stores that are the official seller of a brand. Their products show an "Official store" label: all of them, some brands, or chosen ones. */
export default function OfficialStoresPage() {
  const uid = useId();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-official-stores"], queryFn: () => api.listOfficialStores() });
  const [open, setOpen] = useState(null); // the store being edited or added
  const [notice, setNotice] = useState(null);
  const done = (text) => { setNotice({ ok: true, text }); qc.invalidateQueries({ queryKey: ["admin-official-stores"] }); };
  const fail = (e) => setNotice({ ok: false, text: message(e) });

  const save = useMutation({ mutationFn: ({ id, fields }) => api.setOfficialStore(id, fields), onSuccess: (_, v) => { setOpen(null); done(v.added ? "Store is now official." : "Saved."); }, onError: fail });
  const remove = useMutation({ mutationFn: (id) => api.removeOfficialStore(id), onSuccess: () => { setOpen(null); done("Label removed."); }, onError: fail });
  const busy = save.isPending || remove.isPending;
  const show = (store) => { setNotice(null); setOpen(store); };

  const editor = (store, added) => (
    <Editor key={store.businessId} store={store} added={added} busy={busy} onCancel={() => setOpen(null)}
      onSave={(fields) => save.mutate({ id: store.businessId, fields, added })} />
  );
  const adding = open && !q.data?.some((s) => s.businessId === open.businessId);

  return (
    <section className="panel official" aria-labelledby={`${uid}-t`}>
      <div className="panel__header"><h2 className="heading-sm" id={`${uid}-t`}>Official stores</h2></div>
      <p className="muted">Products of an official store show an “Official store” label. Choose all of them, only some brands, or single products. Shoppers see changes within a few minutes.</p>

      <FindStore onPick={(b) => show(q.data?.find((s) => s.businessId === b.id) ?? { businessId: b.id, name: b.name, town: b.town, all: true, brands: [], items: [], note: null })} />
      <p role="status" className={notice?.ok ? "muted" : "error-text"}>{notice?.text}</p>
      {adding ? editor(open, true) : null}

      {q.isError ? <LoadError onRetry={() => q.refetch()} /> : null}
      {q.isPending ? <p className="muted" role="status">Loading…</p> : null}
      {q.data && q.data.length === 0 ? <p className="muted">No official stores yet. Find a store above to add one.</p> : null}
      <ul className="official__list" aria-label="Official stores">
        {(q.data ?? []).map((store) => (
          <li key={store.businessId} className="official__store">
            <div className="official__head">
              <div>
                <h3 className="heading-flow">{store.name}{store.town ? <span className="muted">, {store.town}</span> : null}</h3>
                <p className="official__summary">{summary(store)}</p>
                {store.note ? <p className="muted">{store.note}</p> : null}
              </div>
              <div className="official__actions">
                <Button size="sm" aria-label={`Edit ${store.name}`} aria-expanded={open?.businessId === store.businessId} onClick={() => show(open?.businessId === store.businessId ? null : store)}>Edit</Button>
                <Button size="sm" aria-label={`Remove ${store.name}`} disabled={busy} onClick={() => remove.mutate(store.businessId)}>Remove</Button>
              </div>
            </div>
            {open?.businessId === store.businessId ? editor(store, false) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FindStore({ onPick }) {
  const uid = useId();
  const [search, setSearch] = useState("");
  const term = search.trim();
  const found = useQuery({ queryKey: ["admin-official-find", term], queryFn: () => api.listBusinesses({ search: term, pageSize: 8 }), enabled: term.length >= 2 });
  return (
    <div className="field official__find">
      <label htmlFor={`${uid}-s`}>Add a store</label>
      <input id={`${uid}-s`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type the store name" autoComplete="off" />
      {term.length >= 2 && found.data?.rows?.length ? (
        <ul aria-label="Matching stores" className="official__found">
          {found.data.rows.map((b) => <li key={b.id}><button type="button" className="link-button" onClick={() => { setSearch(""); onPick(b); }}>{b.name}{b.town ? `, ${b.town}` : ""}</button></li>)}
        </ul>
      ) : null}
      {term.length >= 2 && found.data?.rows?.length === 0 ? <span className="muted">No store found.</span> : null}
    </div>
  );
}

/** Which of a store's products carry the label. */
function Editor({ store, added, busy, onSave, onCancel }) {
  const uid = useId();
  const products = useQuery({ queryKey: ["admin-business-items", store.businessId], queryFn: () => api.getBusinessItems(store.businessId), retry: false });
  const rows = products.data ?? [];
  // A database without migration 0227 does not return brands and cannot store chosen products.
  const perProduct = rows.length > 0 && "brand" in rows[0];
  const [all, setAll] = useState(store.all);
  const [brands, setBrands] = useState(store.brands);
  const [chosen, setChosen] = useState(() => new Set(store.items ?? []));
  const [note, setNote] = useState(store.note ?? "");
  const [typed, setTyped] = useState("");
  const [filter, setFilter] = useState("");

  const options = [...new Map([...rows.map((r) => r.brand), ...brands].filter(Boolean).map((b) => [key(b), b.trim()])).values()].sort((a, b) => a.localeCompare(b));
  const picked = new Set(brands.map(key));
  const byBrand = (row) => Boolean(row.brand) && picked.has(key(row.brand));
  const labelled = rows.filter((row) => all || chosen.has(row.id) || byBrand(row)).length;
  const valid = all || brands.length > 0 || chosen.size > 0;
  const shown = rows.filter((row) => `${row.name} ${row.brand ?? ""}`.toLowerCase().includes(filter.trim().toLowerCase()));

  const toggleBrand = (brand) => setBrands(picked.has(key(brand)) ? brands.filter((b) => key(b) !== key(brand)) : [...brands, brand]);
  const toggleItem = (id) => { const next = new Set(chosen); if (!next.delete(id)) next.add(id); setChosen(next); };
  const addBrand = () => {
    if (typed.trim() && !picked.has(key(typed))) setBrands([...brands, typed.trim()]);
    setTyped("");
  };

  return (
    <form className="official__editor" aria-label={`Label settings for ${store.name}`} onSubmit={(e) => { e.preventDefault(); if (valid) onSave({ all, brands: all ? [] : brands, items: all ? [] : [...chosen], note: note.trim() || null }); }}>
      {added ? <h3 className="heading-flow">{store.name}{store.town ? `, ${store.town}` : ""}</h3> : null}
      <fieldset className="official__mode">
        <legend className="sr-only">Which products</legend>
        <label><input type="radio" name={`${uid}-m`} checked={all} onChange={() => setAll(true)} /> All products</label>
        <label><input type="radio" name={`${uid}-m`} checked={!all} onChange={() => setAll(false)} /> Only some brands or products</label>
      </fieldset>

      {all ? null : (
        <>
          <fieldset className="official__brands">
            <legend>Brands</legend>
            {options.map((brand) => (
              <label key={key(brand)} className="official__chip"><input type="checkbox" checked={picked.has(key(brand))} onChange={() => toggleBrand(brand)} /> {brand}</label>
            ))}
            {options.length === 0 ? <span className="muted">No product has a brand yet.</span> : null}
          </fieldset>
          <div className="official__add">
            <label className="field" htmlFor={`${uid}-b`}>Another brand
              <input id={`${uid}-b`} value={typed} maxLength={80} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addBrand(); } }} />
            </label>
            <Button type="button" onClick={addBrand} disabled={!typed.trim()}>Add brand</Button>
          </div>
        </>
      )}

      {products.isPending ? <p className="muted" role="status">Loading products…</p> : null}
      {products.isError ? <LoadError what="the products" error={products.error} onRetry={() => products.refetch()} /> : null}
      {products.data ? <p className="official__count" role="status">{labelled} of {count(rows.length, "product")} will show the label.</p> : null}
      {!all && products.data && rows.length > 0 && !perProduct ? <p className="muted">Choosing single products needs the database update first. Brands work now.</p> : null}
      {!all && perProduct ? (
        <>
          <label className="field">Find a product
            <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </label>
          <ul className="official__products" aria-label="Products">
            {shown.map((row) => (
              <li key={row.id}>
                <label>
                  <input type="checkbox" checked={chosen.has(row.id) || byBrand(row)} disabled={byBrand(row)} onChange={() => toggleItem(row.id)} />
                  <span>{row.name}<span className="muted">{byBrand(row) ? ` · ${row.brand} (by brand)` : row.brand ? ` · ${row.brand}` : ""}</span></span>
                </label>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <label className="field">Note (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="For example: authorised dealer, letter seen" />
      </label>
      <div className="official__actions">
        <Button type="submit" variant="primary" disabled={busy || !valid}>{added ? "Make official" : "Save"}</Button>
        <Button type="button" onClick={onCancel} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}
