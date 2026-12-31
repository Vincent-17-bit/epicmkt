import { useEffect, useId, useRef, useState } from "react";
import { suggestProductType } from "@epicmkt/shared";
import { departmentOf, groupByDepartment, searchTypes, suggestedTypes } from "../../AddItem.data.js";
import s from "./TypePicker.module.css";

// "What are you adding?": search, "Your shop usually sells" chips, all departments, and "Other goods".
// Used by the Add item page (first screen) and by the Type step (change the type later). It only picks; the caller decides what happens next.
//   types, departments   the product types this shop may sell (Contract v1 ProductType[]) and the department list
//   categoryId           the shop's category, so its types are suggested first (never a lock)
//   recentIds            type ids the shop used lately
//   currentId            the type already chosen, if any
//   onPick(type)         a type was chosen
//   onOther()            the seller goes on as Other (a real type, "Other goods" to the seller)
export default function TypePicker({ types, departments = [], categoryId, recentIds = [], currentId = null, onPick, onOther, autoFocus = false }) {
  const uid = useId();
  const ids = { search: `${uid}-search`, hint: `${uid}-hint`, status: `${uid}-status` };
  const root = useRef(null);
  const input = useRef(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(() => new Set());

  useEffect(() => { if (autoFocus) input.current?.focus(); }, [autoFocus]);

  const query = q.trim();
  const found = searchTypes(types, departments, query);
  // A name typed in the box (not only a type word) is read for a likely type, offered as one tap. Never chosen for the seller.
  const guess = query.length >= 3 ? suggestProductType(query, types, { categoryId }) : null;
  const guessed = guess?.typeId ? types.find((t) => t.id === guess.typeId) ?? null : null;
  const chips = suggestedTypes(types, { categoryId, recentIds });
  const groups = groupByDepartment(types, departments);

  const toggleGroup = (id) => setOpen((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  // Arrow keys move through the choices; Escape clears the search. Everything is still reachable with Tab.
  const onKeyDown = (e) => {
    const onInput = e.target === input.current;
    const onOption = e.target instanceof HTMLElement && e.target.hasAttribute("data-option");
    if (e.key === "Escape" && onInput && q) { e.preventDefault(); e.stopPropagation(); setQ(""); return; }
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !(onInput || onOption)) return;
    const list = [...(root.current?.querySelectorAll("[data-option]") ?? [])].filter((el) => !el.closest("[hidden]"));
    if (!list.length) return;
    e.preventDefault();
    if (onInput) { if (e.key === "ArrowDown") list[0].focus(); return; }
    const i = list.indexOf(e.target);
    if (e.key === "ArrowUp" && i === 0) input.current?.focus();
    else list[Math.min(list.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
  };

  const option = (t, chip = false) => (
    <button type="button" data-option className={chip ? s.chip : s.row} aria-current={t.id === currentId ? "true" : undefined} onClick={() => onPick(t)}>
      <span className={s.name}>{t.name}</span>
      {!chip && <span className={s.dept}>{departmentOf(departments, t.departmentId)}</span>}
    </button>
  );

  return (
    <div ref={root} className={s.picker} onKeyDown={onKeyDown}>
      <label htmlFor={ids.search} className={s.label}>Search for what you sell</label>
      <input
        ref={input} id={ids.search} className={s.search} type="search" value={q} autoComplete="off" enterKeyHint="search" placeholder="Search types"
        aria-describedby={`${ids.hint} ${ids.status}`} onChange={(e) => setQ(e.target.value)}
      />
      <p id={ids.hint} className={s.hint}>Try a word like “bulb”, “perfume” or “A4 paper”.</p>
      <p id={ids.status} role="status" className={query ? s.status : s.sr}>
        {query ? (found.length ? `${found.length} ${found.length === 1 ? "type" : "types"} found` : `No type matches “${query}”`) : ""}
      </p>

      {query && guessed && guessed.id !== currentId ? (
        <p className={s.hint} data-testid="type-suggestion">
          {guess.confidence === "high" ? "Looks like" : "Could be"} <strong>{guessed.name}</strong>{" "}
          <button type="button" className={s.link} onClick={() => onPick(guessed)}>Use {guessed.name}</button>
        </p>
      ) : null}

      {query ? (
        found.length > 0 && <ul className={s.list} aria-label="Search results">{found.map((t) => <li key={t.id}>{option(t)}</li>)}</ul>
      ) : (
        <>
          {chips.length > 0 && (
            <section aria-labelledby={`${uid}-usual`} className={s.block}>
              <h2 id={`${uid}-usual`} className={s.h}>Your shop usually sells</h2>
              <ul className={s.chips}>{chips.map((t) => <li key={t.id}>{option(t, true)}</li>)}</ul>
            </section>
          )}
          <section aria-labelledby={`${uid}-all`} className={s.block}>
            <h2 id={`${uid}-all`} className={s.h}>All departments</h2>
            <ul className={s.depts}>
              {groups.map((g) => {
                const isOpen = open.has(g.id);
                return (
                  <li key={g.id} className={s.dept2}>
                    <button type="button" className={s.deptBtn} aria-expanded={isOpen} aria-controls={`${uid}-d-${g.id}`} onClick={() => toggleGroup(g.id)}>
                      <span>{g.name}</span><span className={s.count} aria-hidden="true">{g.types.length}</span>
                    </button>
                    <ul id={`${uid}-d-${g.id}`} className={s.list} hidden={!isOpen} aria-label={g.name}>
                      {g.types.map((t) => <li key={t.id}>{option(t)}</li>)}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      <section className={s.cant} aria-label="Can't find it?">
        <p className={s.hint}>Can’t find your item? Add it as Other goods.</p>
        <button type="button" className={s.ghost} onClick={() => onOther?.()}>Add as Other goods</button>
      </section>
    </div>
  );
}
