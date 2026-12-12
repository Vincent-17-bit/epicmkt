import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faPlus } from "@fortawesome/free-solid-svg-icons";
import { useFormContext, useWatch } from "react-hook-form";
import { guessCountry, isCountry, listCountries } from "@epicmkt/shared/phone";
import { MaskedField, PhoneField, SelectField, TextField } from "./Field.jsx";
import DocumentsStep from "./DocumentsStep.jsx";
import { ID_ORDER, ID_TYPES, cleanIdNumber, idTypeOf } from "./idTypes.js";
import form from "./form.module.css";
import styles from "./steps.module.css";

const COUNTRY_OPTIONS = () => listCountries().map((c) => [c.iso, c.name]);

export default function YouStep({ category, docs, showErrors }) {
  const { control, setValue, getValues, trigger, getFieldState } = useFormContext();
  const idType = useWatch({ control, name: "owner.idType" });
  const alt = useWatch({ control, name: "altPhone" });
  const idCountry = useWatch({ control, name: "owner.idCountry" });
  // New numbers start in the country of the ID once it is chosen, else the visitor's own country.
  const phoneCountry = isCountry(idCountry) ? idCountry : guessCountry();
  const [showAlt, setShowAlt] = useState(false);
  const t = idTypeOf(idType);

  const choose = (key) => {
    setValue("owner.idType", key, { shouldDirty: true });
    // Carry over what still fits; a passport letter must not stay in a digits-only box.
    const next = cleanIdNumber(key, getValues("owner.idNumber"));
    setValue("owner.idNumber", next, { shouldDirty: true });
    if (next || getFieldState("owner.idNumber").isTouched) trigger("owner.idNumber");
  };

  return (
    <div className={form.grid}>
      <TextField
        name="owner.fullName"
        label="Your full names"
        className={form.span2}
        placeholder="As they appear on your ID"
        autoComplete="name"
        autoCapitalize="words"
        maxLength={80}
        hint="Use the same spelling as your ID or passport."
      />

      <fieldset className={`${form.seg} ${form.span2}`}>
        <legend className={form.segLegend}>Which ID will you use?</legend>
        {ID_ORDER.map((key) => {
          const o = ID_TYPES[key];
          return (
            <label key={key} className={form.segOption}>
              <input type="radio" name="owner-idtype" checked={idType === key} onChange={() => choose(key)} aria-label={o.label} />
              <span className={form.segIcon} aria-hidden="true">
                <FontAwesomeIcon icon={o.icon} />
              </span>
              <span className={form.segText}>
                <strong>{o.label}</strong>
                <small>{o.blurb}</small>
              </span>
              <FontAwesomeIcon icon={faCircleCheck} className={form.segTick} aria-hidden="true" />
            </label>
          );
        })}
      </fieldset>

      <SelectField name="owner.idCountry" label="Country that issued it" placeholder="Choose a country" options={COUNTRY_OPTIONS()} className={form.span2} autoComplete="country" />

      <MaskedField
        name="owner.idNumber"
        label={t.numberLabel}
        className={form.span2}
        hint="Exactly as printed on the document. Spaces and dashes are ignored."
        mask={(v) => cleanIdNumber(idType, v)}
        maxLength={30}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        style={{ fontVariantNumeric: "tabular-nums", letterSpacing: "0.04em" }}
      />

      <PhoneField key={`p-${phoneCountry}`} defaultCountry={phoneCountry} name="phone" label="Your phone number" hint="We may call or message this number while we review. Choose your country, then type the number." />
      <TextField
        name="email"
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="you@example.com"
        hint="Your reference number is sent here."
      />

      {showAlt || alt ? (
        <PhoneField defaultCountry={phoneCountry} name="altPhone" label="Another phone number" optional />
      ) : (
        <button type="button" className={`${styles.addBtn} ${form.span2}`} onClick={() => setShowAlt(true)}>
          <FontAwesomeIcon icon={faPlus} /> Add another phone number
        </button>
      )}
      <div className={form.span2}>
        <DocumentsStep category={category} docs={docs} showErrors={showErrors} only={(g) => g === "You"} />
      </div>
    </div>
  );
}
