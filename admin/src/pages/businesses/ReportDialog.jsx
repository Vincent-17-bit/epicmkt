import { useState } from "react";
import { getUserTimeZone } from "@epicmkt/shared";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import Modal from "../../components/Modal.jsx";
import { downloadCsv, saveFile, toCsv } from "../../components/DataTable/csv.js";
import { useToast } from "../../components/Toast.jsx";
import { REPORT_COLUMNS, REPORT_GROUPS, groupById, reportFileName, reportRows } from "../../lib/businessReport.js";
import { downloadStamp, stampedName } from "../../lib/downloadStamp.js";
import { exportErrorText } from "../../lib/serverExport.js";

/** Choose which businesses and which file, then download every owner and business detail for them. */
export default function ReportDialog({ filters, filterCount, onClose }) {
  const toast = useToast();
  const [group, setGroup] = useState("all");
  const [format, setFormat] = useState("xlsx");
  const [useFilters, setUseFilters] = useState(filterCount > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const download = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const extra = { filters: useFilters ? filters : {} };
      // "All" in the table leaves the recycle bin out, so it is fetched on its own.
      const [current, deleted] = await Promise.all([
        api.listAllBusinesses({ extra: { ...extra, tab: "all" } }),
        api.listAllBusinesses({ extra: { ...extra, tab: "deleted" } }),
      ]);
      const chosen = [...new Map([...current, ...deleted].map((row) => [row.id, row])).values()].filter(groupById(group).match);
      if (!chosen.length) return setError("No business matches this choice, so there is nothing to download.");
      const details = await api.getBusinessReportDetails({ ids: chosen.map((row) => row.id), timeZone: getUserTimeZone() });
      const rows = reportRows(chosen, details);
      const name = reportFileName(group);
      const title = groupById(group).title;
      const filtersText = useFilters && filterCount ? `Narrowed by ${filterCount} screen ${filterCount === 1 ? "filter" : "filters"}` : "No extra filters";
      if (format === "csv") {
        const columns = ["No.", ...REPORT_COLUMNS.map((column) => column.header)].map((header, i) => ({ header, accessor: (row) => row[i] }));
        downloadCsv(`${name}.csv`, toCsv(columns, rows));
      } else {
        const { reportWorkbook } = await import("../../lib/reportWorkbook.js");
        const stamp = downloadStamp();
        saveFile(stampedName(`${name}.xlsx`, stamp), await reportWorkbook({ title, stamp, filtersText, columns: REPORT_COLUMNS, rows }));
      }
      toast.push({ message: `Downloaded ${rows.length} ${rows.length === 1 ? "business" : "businesses"}.` });
      return onClose();
    } catch (failure) {
      // An older admin-export function does not know the report yet and answers "bad_request".
      return setError(failure?.code === "bad_request" ? "The export function in Supabase needs updating before reports work." : exportErrorText(failure?.code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Download report" onClose={busy ? () => {} : onClose}>
      <form className="modal__form" onSubmit={download}>
        <p className="modal__summary">Owner and business details, numbered, with your name and the time. The file holds phone numbers and emails, so keep it private.</p>
        <label className="field">
          Which businesses
          <select value={group} onChange={(event) => { setGroup(event.target.value); setError(""); }}>
            {REPORT_GROUPS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label className="field">
          File type
          <select value={format} onChange={(event) => setFormat(event.target.value)}>
            <option value="xlsx">Excel, with logo and design</option>
            <option value="csv">CSV, plain data</option>
          </select>
        </label>
        {filterCount ? (
          <label className="report-check">
            <input type="checkbox" checked={useFilters} onChange={(event) => setUseFilters(event.target.checked)} />
            Also apply the {filterCount} {filterCount === 1 ? "filter" : "filters"} set on this screen
          </label>
        ) : (
          <p className="muted">To narrow by category, county, plan or date, set Filters on the screen first.</p>
        )}
        {error ? <p className="modal__error" role="alert">{error}</p> : null}
        <div className="modal__footer">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Preparing" : "Download"}</Button>
        </div>
      </form>
    </Modal>
  );
}
