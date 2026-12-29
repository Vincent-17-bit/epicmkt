import { describe, expect, it } from "vitest";
import { REPORT_COLUMNS, REPORT_GROUPS, groupById, reportFileName, reportRows, withoutEmptyColumns } from "./businessReport.js";
import { reportWorkbook } from "./reportWorkbook.js";
import { reportPdf } from "./reportPdf.js";
import { toCsv } from "../components/DataTable/csv.js";
import { downloadStamp, setDownloader, stampedName } from "./downloadStamp.js";

const row = (over) => ({ id: "1", name: "Zed", status: "live", state: "live", paidUntil: "2999-01-01", strikes: 0, openFlags: 0, ...over });
const rows = [
  row({}),
  row({ id: "2", name: "Ann", strikes: 1 }),
  row({ id: "3", name: "Bob", status: "suspended", state: "suspended", strikes: 3 }),
  row({ id: "4", name: "Cat", deleted: true }),
];
const ids = (group) => rows.filter(groupById(group).match).map((r) => r.id);

describe("business report", () => {
  it("picks the businesses each choice names", () => {
    expect(ids("shown")).toEqual(["1", "2", "3", "4"]);
    expect(ids("all")).toEqual(["1", "2", "3", "4"]);
    expect(ids("active")).toEqual(["1", "2"]);
    expect(ids("deleted")).toEqual(["4"]);
    expect(ids("strikes")).toEqual(["2", "3"]);
    expect(ids("warning")).toEqual(["2"]);
    expect(new Set(REPORT_GROUPS.map((g) => g.title)).size).toBe(REPORT_GROUPS.length);
  });

  it("numbers the rows in name order and fills owner details", () => {
    const out = reportRows(rows.slice(0, 2), [{ id: "2", owner_full_name: "Ann W", owner_email: "a@x.co", email: "shop@x.co" }]);
    expect(out.map((r) => [r[0], r[1]])).toEqual([[1, "Ann"], [2, "Zed"]]);
    const at = (header) => out[0][1 + REPORT_COLUMNS.findIndex((c) => c.header === header)];
    expect([at("Owner name"), at("Owner email"), at("Store email")]).toEqual(["Ann W", "a@x.co", "shop@x.co"]);
  });

  it("names the file after the choice and the time, and makes a real Excel file", async () => {
    setDownloader("Vincent");
    const stamp = downloadStamp(new Date("2026-12-28T11:36:00Z"), "Africa/Nairobi");
    expect(stampedName(`${reportFileName("strikes")}.xlsx`, stamp)).toBe("epicmkt-businesses-with-strikes_2026-12-28-1436.xlsx");
    const blob = await reportWorkbook({ title: "T", stamp, filtersText: "None", columns: REPORT_COLUMNS, rows: reportRows(rows, []) });
    expect(blob.size).toBeGreaterThan(5000);
  });

  it("leaves out empty columns and writes phone numbers so a spreadsheet keeps them as written", () => {
    const filled = withoutEmptyColumns(REPORT_COLUMNS, reportRows(rows, [{ id: "1", owner_phone: "+254712345678" }]));
    expect(filled.columns.map((c) => c.header)).toContain("Owner phone");
    expect(filled.columns.map((c) => c.header)).not.toContain("Website");
    expect(toCsv([{ header: "Phone", accessor: (r) => r }], ["+254712345678", "=1+1"])).toBe("Phone\r\n(+254) 712 345 678\r\n'=1+1");
  });

  it("makes a real PDF that runs onto more pages", async () => {
    const many = Array.from({ length: 30 }, (_, i) => row({ id: String(i), name: `Shop ${i}` }));
    const blob = reportPdf({ title: "All businesses", stamp: downloadStamp(), filtersText: "No extra filters", columns: REPORT_COLUMNS, rows: reportRows(many, []) });
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(5000);
  });
});
