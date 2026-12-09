import { useState } from "react";
import { OTHER_TYPE_ID, hasNoTypeEvidence, needsProductType, suggestProductType } from "@epicmkt/shared";
import { SectionCard } from "../parts.jsx";
import Modal from "../../Modal.jsx";
import TypePicker from "./TypePicker.jsx";
import { useProductTypes } from "./useProductTypes.js";
import { departmentOf, requestType } from "../../AddItem.data.js";
import styles from "../editor.module.css";

// The product type of the item, with a way to change it. An item with no type (an old one, an import) is asked for one: a live item needs a type.
export default function TypeStep({ form, patch, errors }) {
  const { categoryId, types, departments, loading, error } = useProductTypes();
  const [picking, setPicking] = useState(false);
  const [next, setNext] = useState(undefined); // undefined: nothing chosen yet; null: Other goods; otherwise a type
  const currentId = form.productTypeId ?? null;
  const current = types.find((t) => t.id === currentId) ?? null;
  const untyped = needsProductType(form);
  const label = untyped ? "No type chosen yet" : hasNoTypeEvidence(currentId) ? "Other goods" : current?.name ?? "Your chosen type";
  // An item that is Other (or an old one with no type) and has a name gets a one-tap suggestion; the seller is never switched without asking.
  const guess = hasNoTypeEvidence(currentId) && form.name ? suggestProductType(form.name, types, { categoryId }) : null;
  const guessed = guess?.typeId ? types.find((t) => t.id === guess.typeId) ?? null : null;

  // Nothing to reset when there was no type, so the first choice is applied at once; changing a type asks first.
  const choose = (t) => {
    if ((t?.id ?? null) === currentId) { setPicking(false); return; }
    if (untyped) { patch("productTypeId", t?.id ?? OTHER_TYPE_ID); close(); return; }
    setNext(t);
  };
  const OTHER = { id: OTHER_TYPE_ID, name: "Other goods" };
  const close = () => { setPicking(false); setNext(undefined); };
  const confirm = () => { patch("productTypeId", next?.id ?? null); close(); };
  const nextLabel = next === undefined ? "" : next?.name ?? "Other goods";

  return (
    <SectionCard id="type" title="Type" why="The type decides which details we ask for, so pick the one that fits best. An item needs a type before it can be visible. You can change it later.">
      <p>
        <strong>{label}</strong>
        {current && departmentOf(departments, current.departmentId) ? <span> in {departmentOf(departments, current.departmentId)}</span> : null}
      </p>
      {guessed && (
        <p role="status" data-testid="type-suggestion">
          Your name looks like <strong>{guessed.name}</strong>.{" "}
          <button type="button" className={styles.btnGhost} onClick={() => patch("productTypeId", guessed.id)}>Use {guessed.name}</button>
        </p>
      )}
      <button type="button" className={styles.btnGhost} disabled={loading || error} onClick={() => setPicking(true)}>{untyped ? "Choose type" : "Change type"}</button>
      {errors?.productTypeId && <p role="alert" data-testid="type-error">{errors.productTypeId}</p>}
      {error && <p role="alert">We could not load the list of types.</p>}

      <Modal open={picking && next === undefined} onClose={() => { if (next === undefined) close(); }} title={untyped ? "Choose the type" : "Change the type"} labelId="type-picker-title" sheet>
        <TypePicker autoFocus types={types} departments={departments} categoryId={categoryId} currentId={currentId} onPick={choose} onRequestType={requestType} onOther={() => choose(OTHER)} />
      </Modal>
      <Modal
        open={picking && next !== undefined} onClose={close} title="Change the type?" labelId="type-confirm-title"
        footer={(
          <>
            <button type="button" className={styles.btnGhost} onClick={close}>Keep {label}</button>
            <button type="button" className={styles.btnPrimary} onClick={confirm}>Change to {nextLabel}</button>
          </>
        )}
      >
        <p>The details that belong to {label} will reset, such as its type-specific rows. Your name, photos, price and stock stay as they are.</p>
      </Modal>
    </SectionCard>
  );
}
