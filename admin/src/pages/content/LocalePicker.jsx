// Language and region for a piece of content. Region is empty for "everywhere", or a two-letter country code in capitals.
export default function LocalePicker({ config, locale, region, onChange, idPrefix }) {
  return (
    <div className="settings-grid">
      <div className="setting-group">
        <label htmlFor={`${idPrefix}-locale`}>Language</label>
        <select id={`${idPrefix}-locale`} value={locale} onChange={(e) => onChange({ locale: e.target.value, region })}>
          {config.locales.map((l) => <option key={l} value={l}>{l}{l === config.defaultLocale ? " (default)" : ""}</option>)}
        </select>
      </div>
      <div className="setting-group">
        <label htmlFor={`${idPrefix}-region`}>Region (optional)</label>
        <input id={`${idPrefix}-region`} value={region} maxLength={2} placeholder="Everywhere" onChange={(e) => onChange({ locale, region: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })} />
        <span className="muted">A country code such as KE. Leave empty for everywhere.</span>
      </div>
    </div>
  );
}
