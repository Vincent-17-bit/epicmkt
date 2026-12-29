import { useState } from "react";
import { getUserTimeZone } from "@epicmkt/shared";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import Modal from "../../components/Modal.jsx";
import { downloadCsv, saveFile, toCsv } from "../../components/DataTable/csv.js";
import { useToast } from "../../components/Toast.jsx";
import { REPORT_COLUMNS, REPORT_GROUPS, groupById, reportFileName, reportRows, withoutEmptyColumns } from "../../lib/businessReport.js";
import { downloadStamp, stampedName } from "../../lib/downloadStamp.js";
import { exportErrorText } from "../../lib/serverExport.js";

/** Choose which businesses and which file, then download every owner and business detail for them. */
export default function ReportDialog({ fetchShown, filters, filterCount, onClose }) {
  const toast = useToast();
  const [group, setGroup] = useState("shown");
  const [format, setFormat] = useState(() => (window.matchMedia?.("(pointer: coarse)").matches ? "pdf" : "xlsx"));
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
      const [current, deleted] =
        group === "shown"
          ? [await fetchShown(), []]
          : await Promise.all([api.listAllBusinesses({ extra: { ...extra, tab: "all" } }), api.listAllBusinesses({ extra: { ...extra, tab: "deleted" } })]);
      const chosen = [...new Map([...current, ...deleted].map((row) => [row.id, row])).values()].filter(groupById(group).match);
      if (!chosen.length) return setError("No business matches this choice, so there is nothing to download.");
      const ids = chosen.map((row) => row.id);
      let details = [];
      let missing = "";
      try {
        details = await api.getBusinessReportDetails({ ids, timeZone: getUserTimeZone() });
      } catch (failure) {
        if (failure?.code !== "bad_request") throw failure;
        // An export function that has not been updated does not know the report. The plain export still records the download.
        await api.exportDataset({ dataset: "businesses", ids, timeZone: getUserTimeZone() });
        missing = " Owner emails and application details are missing until the export function in Supabase is updated.";
      }
      const rows = reportRows(chosen, details);
      const name = reportFileName(group);
      const stamp = downloadStamp();
      const report = {
        title: groupById(group).title,
        stamp,
        filtersText: useFilters && filterCount ? `Narrowed by ${filterCount} screen ${filterCount === 1 ? "filter" : "filters"}` : "No extra filters",
        columns: REPORT_COLUMNS,
        rows,
      };
      if (format === "csv") {
        const filled = withoutEmptyColumns(REPORT_COLUMNS, rows);
        const columns = ["No.", ...filled.columns.map((column) => column.header)].map((header, i) => ({ header, accessor: (row) => row[i] }));
        downloadCsv(`${name}.csv`, toCsv(columns, filled.rows));
      } else if (format === "pdf") {
        const { reportPdf } = await import("../../lib/reportPdf.js");
        saveFile(stampedName(`${name}.pdf`, stamp), reportPdf(report));
      } else {
        const { reportWorkbook } = await import("../../lib/reportWorkbook.js");
        saveFile(stampedName(`${name}.xlsx`, stamp), await reportWorkbook(report));
      }
      toast.push({ message: `Downloaded ${rows.length} ${rows.length === 1 ? "business" : "businesses"}.${missing}` });
      return onClose();
    } catch (failure) {
      return setError(exportErrorText(failure?.code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Download" onClose={busy ? () => {} : onClose}>
      <form className="modal__form" onSubmit={download}>
        <p className="modal__summary">Owner and business details. Keep the file private: it has phone numbers and emails.</p>
        <label className="field">
          Which businesses
          <select value={group} onChange={(event) => { setGroup(event.target.value); setError(""); }}>
            {REPORT_GROUPS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {groupById(group).hint ? <p className="muted">{groupById(group).hint}</p> : null}
        <label className="field">
          File type
          <select value={format} onChange={(event) => setFormat(event.target.value)}>
            <option value="pdf">PDF, easy to read on a phone</option>
            <option value="xlsx">Excel, designed spreadsheet</option>
            <option value="csv">CSV, plain data for other programs</option>
          </select>
        </label>
        {format === "csv" ? <p className="muted">A CSV file cannot hold any design. For Excel, choose Excel.</p> : null}
        {group === "shown" ? null : filterCount ? (
          <label className="report-check">
            <input type="checkbox" checked={useFilters} onChange={(event) => setUseFilters(event.target.checked)} />
            Also apply the {filterCount} screen {filterCount === 1 ? "filter" : "filters"}
          </label>
        ) : (
          <p className="muted">To narrow further, set Filters first.</p>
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
