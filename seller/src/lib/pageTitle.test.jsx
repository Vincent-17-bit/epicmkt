import { describe, expect, it } from "vitest";
import { pageTitle } from "./pageTitle.js";

describe("browser tab titles", () => {
  it.each([
    ["/login", "Sign in | EpicMKT Seller"],
    ["/business/catalog", "My listings | EpicMKT Seller"],
    ["/business/catalog/it-fade", "My listings | EpicMKT Seller"],
    ["/business/catalog/it-fade/edit", "Edit item | EpicMKT Seller"],
    ["/business/catalog/add/table", "Add many items | EpicMKT Seller"],
    ["/business/settings", "Settings | EpicMKT Seller"],
    ["/somewhere-else", "EpicMKT Seller"],
  ])("%s", (path, title) => expect(pageTitle(path)).toBe(title));
});
