// The PDF for "Download": one readable block per business, made for a phone screen or a printer.
// Loaded only when a report is made, so it adds nothing to the admin's first download.
import { jsPDF } from "jspdf";
import logo from "../assets/logoReport.js";
import { readablePhone } from "./phone.js";

const BRAND = [29, 78, 216];
const INK = [17, 24, 39];
const MUTED = [88, 96, 112];
const LINE = [214, 219, 228];
const BAND = [238, 242, 251];

// Millimetres on an A4 page.
const PAGE = { width: 210, height: 297, margin: 12 };
const WIDTH = PAGE.width - PAGE.margin * 2;
const PER_LINE = 3;
const COLUMN = WIDTH / PER_LINE;
const LINE_HEIGHT = 4;

// The built-in PDF fonts only hold Western European letters; anything else would print as noise.
const clean = (value) => readablePhone(String(value)).normalize("NFC").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");

export function reportPdf({ title, stamp, filtersText, columns, rows }) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const write = (text, x, y, { size = 10, bold = false, color = INK, align = "left" } = {}) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(...color);
    pdf.text(text, x, y, { align });
  };

  let y = PAGE.margin;
  pdf.addImage(`data:image/png;base64,${logo}`, "PNG", PAGE.margin, y, 14, 14);
  write("EpicMKT", PAGE.margin + 18, y + 9.5, { size: 20, bold: true, color: BRAND });
  y += 22;
  write(clean(title), PAGE.margin, y, { size: 15, bold: true });
  y += 6;
  for (const line of [
    `${rows.length} ${rows.length === 1 ? "business" : "businesses"} · ${filtersText}`,
    `Downloaded by ${stamp.by} on ${stamp.on}`,
    "Confidential: contains personal contact details",
    "To keep it short, empty details, \"No\" answers and zero counts are left out.",
  ]) {
    for (const part of pdf.setFontSize(10).splitTextToSize(clean(line), WIDTH)) {
      write(part, PAGE.margin, y, { color: MUTED });
      y += LINE_HEIGHT;
    }
  }
  y += 3;

  const statusAt = columns.findIndex((column) => column.header === "Status");
  for (const [number, ...values] of rows) {
    const fields = columns
      .map((column, index) => ({ header: column.header, value: values[index] }))
      .filter((field, index) => index !== 0 && index !== statusAt && !["", null, undefined, "No", 0].includes(field.value));

    // A few fields to a line; each line is as tall as its longest value.
    pdf.setFont("helvetica", "normal").setFontSize(9);
    const lines = [];
    for (let i = 0; i < fields.length; i += PER_LINE) {
      const group = fields.slice(i, i + PER_LINE).map((field) => ({ header: field.header, parts: pdf.splitTextToSize(clean(field.value), COLUMN - 5) }));
      lines.push({ group, height: 3.6 + Math.max(...group.map((field) => field.parts.length)) * LINE_HEIGHT });
    }
    pdf.setFont("helvetica", "bold").setFontSize(12);
    const name = pdf.splitTextToSize(`${number}. ${clean(values[0])}`, WIDTH - 46);
    const band = 4 + name.length * 5.5;
    const height = band + lines.reduce((sum, line) => sum + line.height, 0) + 3;

    if (y + height > PAGE.height - PAGE.margin - 6) {
      pdf.addPage();
      y = PAGE.margin;
    }
    pdf.setFillColor(...BAND).rect(PAGE.margin, y, WIDTH, band, "F");
    pdf.setDrawColor(...LINE).setLineWidth(0.3).rect(PAGE.margin, y, WIDTH, height, "S");
    write(name, PAGE.margin + 3, y + 6, { size: 12, bold: true });
    if (statusAt >= 0) write(clean(values[statusAt]), PAGE.margin + WIDTH - 3, y + 6, { bold: true, color: BRAND, align: "right" });

    let top = y + band + 3.5;
    for (const line of lines) {
      line.group.forEach((field, side) => {
        const x = PAGE.margin + 3 + side * COLUMN;
        write(field.header, x, top, { size: 7, color: MUTED });
        field.parts.forEach((part, i) => write(part, x, top + 3.6 + i * LINE_HEIGHT, { size: 9 }));
      });
      top += line.height;
    }
    y += height + 4;
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    write("EpicMKT · Confidential", PAGE.margin, PAGE.height - 6, { size: 8, color: MUTED });
    write(`Page ${page} of ${pages}`, PAGE.width - PAGE.margin, PAGE.height - 6, { size: 8, color: MUTED, align: "right" });
  }
  return pdf.output("blob");
}
