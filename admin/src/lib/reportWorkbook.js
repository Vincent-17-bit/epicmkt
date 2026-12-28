// The designed Excel file for "Download report": logo, title, who and when, then the numbered table.
// Loaded only when a report is made, so it adds nothing to the admin's first download.
import writeXlsxFile from "write-excel-file/universal-single-thread";
import { printedPageHeaderFooter } from "write-excel-file/features";
import logo from "../assets/logoReport.js";

const BRAND = "#1d4ed8";
const LINE = "#d6dbe4";
const ZEBRA = "#f3f6fb";
const HEADER_ROW = 5; // rows above the table: brand, title, who and when, filters, blank

const logoBlob = () => new Blob([Uint8Array.from(atob(logo), (c) => c.charCodeAt(0))], { type: "image/png" });

export async function reportWorkbook({ title, stamp, filtersText, columns, rows }) {
  const banner = (value, extra) => [null, { value, ...extra }];
  const head = ["No.", ...columns.map((column) => column.header)].map((value) => ({
    value, fontWeight: "bold", textColor: "#ffffff", backgroundColor: BRAND, borderColor: LINE, alignVertical: "center", wrap: true, height: 32,
  }));
  const body = rows.map((row, index) =>
    row.map((value) => ({
      // Text stays text: a phone number keeps its plus sign and a name can never become a formula.
      value: value === "" ? null : value,
      type: typeof value === "number" ? Number : String,
      borderColor: LINE,
      alignVertical: "top",
      ...(index % 2 ? { backgroundColor: ZEBRA } : {}),
    })),
  );
  const data = [
    banner("EpicMKT", { indent: 1, fontWeight: "bold", fontSize: 20, textColor: BRAND, height: 40, alignVertical: "center" }),
    banner(title, { indent: 1, fontWeight: "bold", fontSize: 15 }),
    banner(`${rows.length} ${rows.length === 1 ? "business" : "businesses"} · Downloaded by ${stamp.by} on ${stamp.on}`, { indent: 1, textColor: "#4b5563" }),
    banner(`${filtersText} · Confidential: contains personal contact details`, { indent: 1, textColor: "#4b5563" }),
    [],
    head,
    ...body,
  ];
  const result = writeXlsxFile(
    data,
    {
      sheet: "Businesses",
      columns: [{ width: 8 }, ...columns.map((column) => ({ width: column.width }))],
      orientation: "landscape",
      stickyRowsCount: HEADER_ROW + 1,
      stickyColumnsCount: 2,
      autoFilter: { from: { row: HEADER_ROW + 1, column: 1 }, to: { row: HEADER_ROW + 1 + rows.length, column: columns.length + 1 } },
      images: [{ content: logoBlob(), contentType: "image/png", width: 44, height: 44, dpi: 96, anchor: { row: 1, column: 1 }, offsetX: 2, offsetY: 4, title: "EpicMKT logo" }],
      printedPageFooter: { left: "EpicMKT · Confidential", right: "Page &P of &N" },
    },
    { fontFamily: "Calibri", fontSize: 11, features: [printedPageHeaderFooter] },
  );
  return result.toBlob();
}
