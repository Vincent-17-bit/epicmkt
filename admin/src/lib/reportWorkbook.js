// The designed Excel file for "Download": a numbered list with grouped headings, and a summary tab.
// Loaded only when a report is made, so it adds nothing to the admin's first download.
import writeXlsxFile from "write-excel-file/universal-single-thread";
import { printedPageHeaderFooter } from "write-excel-file/features";
import logo from "../assets/logoReport.js";
import { withoutEmptyColumns } from "./businessReport.js";
import { readablePhone } from "./phone.js";

const BRAND = "#1d4ed8";
const BRAND_DARK = "#163a9e";
const LINE = "#d6dbe4";
const ZEBRA = "#f3f6fb";
const MUTED = "#4b5563";
const HEADER_ROWS = 6; // brand, title, who and when, filters, group headings, column headings

// Background and text for a status, so a problem stands out while scrolling.
const STATUS_COLOURS = {
  Live: ["#dcfce7", "#14532d"],
  "Expiring soon": ["#fef3c7", "#78350f"],
  "In grace": ["#ffedd5", "#7c2d12"],
  Expired: ["#fee2e2", "#7f1d1d"],
  Suspended: ["#fecaca", "#7f1d1d"],
  Paused: ["#e5e7eb", "#1f2937"],
  Unlisted: ["#e5e7eb", "#1f2937"],
  Deleted: ["#374151", "#ffffff"],
};

const logoBlob = () => new Blob([Uint8Array.from(atob(logo), (c) => c.charCodeAt(0))], { type: "image/png" });
const logoImage = () => ({ content: logoBlob(), contentType: "image/png", width: 44, height: 44, dpi: 96, anchor: { row: 1, column: 1 }, offsetX: 2, offsetY: 4, title: "EpicMKT logo" });
const banner = (value, extra) => [null, { value, ...extra }];
const heading = (value, extra) => ({ value, fontWeight: "bold", textColor: "#ffffff", backgroundColor: BRAND, borderColor: LINE, alignVertical: "center", ...extra });

const titleRows = (title, lines) => [
  banner("EpicMKT", { indent: 1, fontWeight: "bold", fontSize: 20, textColor: BRAND, height: 40, alignVertical: "center" }),
  banner(title, { indent: 1, fontWeight: "bold", fontSize: 15 }),
  ...lines.map((line) => banner(line, { indent: 1, textColor: MUTED })),
];

// One body cell. Text stays text: a phone number keeps its plus sign and a name can never become a formula.
function cell(value, column, shade) {
  const base = { borderColor: LINE, alignVertical: "center", height: 20, ...(shade ? { backgroundColor: ZEBRA } : {}) };
  if (value === "" || value == null) return { ...base, value: null };
  if (column.kind === "date") return { ...base, value: new Date(`${value}T00:00:00Z`), type: Date, format: "dd mmm yyyy", align: "left", indent: 1 };
  if (typeof value === "number") return { ...base, value, type: Number, align: "center", ...(column.kind === "money" ? { format: "#,##0" } : {}) };
  const colours = column.header === "Status" ? STATUS_COLOURS[value] : null;
  return {
    ...base,
    value: readablePhone(String(value)),
    type: String,
    indent: 1,
    ...(colours ? { backgroundColor: colours[0], textColor: colours[1], fontWeight: "bold" } : {}),
    ...(column.header === "Business name" ? { fontWeight: "bold" } : {}),
  };
}

// The row of group headings: each name spans its columns. The number column has none.
function sectionRow(columns) {
  const row = [heading(null, { backgroundColor: BRAND_DARK }), ...columns.map(() => null)];
  columns.forEach((column, i) => {
    if (i && columns[i - 1].section === column.section) return;
    const span = columns.filter((other) => other.section === column.section).length;
    row[i + 1] = heading(column.section, { columnSpan: span, backgroundColor: BRAND_DARK, indent: 1, height: 20 });
  });
  return row;
}

// How many businesses have each value of one column, most first, with the total under them.
function countTable(label, header, columns, rows) {
  const at = columns.findIndex((column) => column.header === header) + 1;
  if (!at) return []; // the column is empty for everyone, so it was left out
  const counts = new Map();
  for (const row of rows) counts.set(row[at] || "Not set", (counts.get(row[at] || "Not set") ?? 0) + 1);
  const line = (name, count, extra) => [null, { value: name, type: String, borderColor: LINE, indent: 1, ...extra }, { value: count, type: Number, borderColor: LINE, align: "center", ...extra }];
  return [
    [null, heading(label, { indent: 1, height: 22 }), heading("Businesses", { align: "center" })],
    ...[...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => line(name, count)),
    line("Total", rows.length, { fontWeight: "bold", backgroundColor: ZEBRA }),
    [],
  ];
}

export async function reportWorkbook({ title, stamp, filtersText, columns: allColumns, rows: allRows }) {
  const { columns, rows } = withoutEmptyColumns(allColumns, allRows);
  const total = `${rows.length} ${rows.length === 1 ? "business" : "businesses"}`;
  const lines = [`${total} · Downloaded by ${stamp.by} on ${stamp.on}`, `${filtersText} · Confidential: contains personal contact details`];

  const list = [
    ...titleRows(title, lines),
    sectionRow(columns),
    [heading("No.", { align: "center", height: 34 }), ...columns.map((column) => heading(column.header, { wrap: true, indent: 1 }))],
    ...rows.map((row, index) => [
      cell(row[0], {}, index % 2),
      ...columns.map((column, i) => cell(row[i + 1], column, index % 2)),
    ]),
  ];
  const summary = [...titleRows(`${title}: summary`, lines), [], ...countTable("Status", "Status", columns, rows), ...countTable("Plan", "Plan", columns, rows), ...countTable("County", "County", columns, rows)];
  const footer = { left: "EpicMKT · Confidential", right: "Page &P of &N" };

  const result = writeXlsxFile(
    [
      {
        sheet: "Businesses",
        data: list,
        columns: [{ width: 8 }, ...columns.map((column) => ({ width: column.width + 2 }))],
        orientation: "landscape",
        stickyRowsCount: HEADER_ROWS,
        stickyColumnsCount: 2,
        autoFilter: { from: { row: HEADER_ROWS, column: 1 }, to: { row: HEADER_ROWS + rows.length, column: columns.length + 1 } },
        images: [logoImage()],
        printedPageFooter: footer,
      },
      { sheet: "Summary", data: summary, columns: [{ width: 8 }, { width: 34 }, { width: 16 }], images: [logoImage()], printedPageFooter: footer },
    ],
    { fontFamily: "Calibri", fontSize: 11, features: [printedPageHeaderFooter] },
  );
  return result.toBlob();
}
