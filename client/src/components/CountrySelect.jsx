import { useId } from "react";
import { COUNTRIES } from "@epicmkt/shared";
import { t } from "../i18n/index.js";
import { useBuyerCountry } from "../stores/country.js";

/** The buyer's country, one native select shared by the item page and the Saved drawer. */
export default function CountrySelect({ className, labelClassName, selectClassName }) {
  const uid = useId();
  const { country, choose } = useBuyerCountry();
  return (
    <div className={className}>
      <label htmlFor={`${uid}-country`} className={labelClassName}>{t("ship.country")}</label>
      <select id={`${uid}-country`} className={selectClassName} value={country ?? ""} onChange={(e) => choose(e.target.value || null)}>
        {country === null && <option value="">{t("ship.pick")}</option>}
        {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
    </div>
  );
}
