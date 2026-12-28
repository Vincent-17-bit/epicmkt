import { downloadStamp, stampedName } from "../../lib/downloadStamp.js";
const cell = (value) => {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const csvLine = (values) => values.map(cell).join(",");

export function toCsv(columns, rows) {
  const head = csvLine(columns.map((column) => column.header));
  const body = rows.map((row) =>
    columns.map((column) => cell(column.csv ? column.csv(row) : column.accessor ? column.accessor(row) : "")).join(","),
  );
  return [head, ...body].join("\r\n");
}

/** Saves a CSV. The file name carries the time, and the first lines say who downloaded it and when. */
export function downloadCsv(name, text) {
  const stamp = downloadStamp();
  saveFile(stampedName(name, stamp), new Blob(["\uFEFF", `${csvLine(["Downloaded by", stamp.by])}\r\n${csvLine(["Downloaded on", stamp.on])}\r\n\r\n`, text], { type: "text/csv;charset=utf-8" }));
}

export function saveFile(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
