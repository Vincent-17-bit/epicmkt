import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ContactPanel, { contactRows } from "./ContactPanel.jsx";

describe("Contact EpicMKT", () => {
  it("builds the same rows as the client footer from the same values", () => {
    const rows = contactRows({ phone: "0759217355", whatsapp: "0759217355", email: "epicmkt.app@gmail.com", url: "https://epicmkt.app" });
    expect(rows.map((r) => r.label)).toEqual(["+254 759 217 355", "WhatsApp +254 759 217 355", "epicmkt.app@gmail.com", "Contact page"]);
    expect(rows[0].href).toBe("tel:+254759217355");
    expect(rows[1].href).toMatch(/^https:\/\/wa\.me\/254759217355/);
    expect(rows[2].href).toBe("mailto:epicmkt.app@gmail.com");
    expect(rows[3].href).toBe("https://epicmkt.app/contact");
  });

  it("uses what the admin saved over the deploy defaults, and every row is a link", () => {
    const rows = contactRows(
      { phone: "0700000000", whatsapp: "", email: "old@x.test", url: "https://epicmkt.app" },
      { phone: "0711222333", whatsapp: "0711222333", email: "help@epicmkt.test" }
    );
    expect(rows.find((r) => r.key === "phone").href).toBe("tel:+254711222333");
    expect(rows.find((r) => r.key === "email").href).toBe("mailto:help@epicmkt.test");
    expect(rows.some((r) => r.key === "town")).toBe(false);
    expect(rows.some((r) => r.key === "hours")).toBe(false);
    expect(rows.every((r) => r.href)).toBe(true);
  });

  it("leaves out anything not set", () => {
    expect(contactRows({ phone: "", whatsapp: "", email: "", url: "" })).toEqual([]);
  });

  it("says so when nothing is set up", () => {
    render(<ContactPanel />);
    expect(screen.getByRole("heading", { name: "Contact EpicMKT" })).toBeTruthy();
  });
});
