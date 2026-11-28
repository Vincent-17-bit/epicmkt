import { beforeEach, describe, expect, it, vi } from "vitest";

const exportDataset = vi.fn();
vi.mock("../api/index.js", () => ({ api: { exportDataset } }));
const saved = [];
vi.mock("../components/DataTable/csv.js", () => ({ downloadCsv: (name, text) => saved.push([name, text]) }));
const { exportThroughServer, exportErrorText } = await import("./serverExport.js");

const toast = { push: vi.fn() };
beforeEach(() => { exportDataset.mockReset(); toast.push.mockReset(); saved.length = 0; });

describe("exportThroughServer", () => {
  it("sends the admin's time zone and ids, saves the file under the server's name and says how many rows", async () => {
    exportDataset.mockResolvedValue({ text: "﻿id\r\n1\r\n", filename: "epicmkt-businesses-20261014.csv", rows: 1, truncated: false });
    expect(await exportThroughServer({ dataset: "businesses", ids: ["a"], toast, timeZone: "Asia/Kathmandu" })).toBe(true);
    expect(exportDataset).toHaveBeenCalledWith({ dataset: "businesses", ids: ["a"], from: undefined, to: undefined, timeZone: "Asia/Kathmandu" });
    expect(saved).toEqual([["epicmkt-businesses-20261014.csv", "id\r\n1\r\n"]]);
    expect(toast.push).toHaveBeenCalledWith({ message: "Exported 1 row." });
  });

  it("says when the 10,000 row cap cut the file", async () => {
    exportDataset.mockResolvedValue({ text: "id", filename: "x.csv", rows: 10000, truncated: true });
    await exportThroughServer({ dataset: "payments", toast });
    expect(toast.push.mock.calls[0][0].message).toMatch(/first 10,000 rows/);
  });

  it.each([["forbidden", /role cannot export/], ["rate_limited", /exported a lot/], ["unauthorized", /session ended/], ["weird", /export failed/]])("%s becomes a readable message and saves nothing", async (code, text) => {
    exportDataset.mockRejectedValue(Object.assign(new Error(code), { code }));
    expect(await exportThroughServer({ dataset: "audit", toast })).toBe(false);
    expect(toast.push).toHaveBeenCalledWith({ message: expect.stringMatching(text), tone: "error" });
    expect(saved).toEqual([]);
    expect(exportErrorText(code)).toMatch(text);
  });
});
