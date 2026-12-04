import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ContactPanel, { contactRows } from "./ContactPanel.jsx";

describe("Contact EpicMKT", () => {
  it("builds the same rows as the client footer from the same values", () => {
    const rows = contactRows({ phone: "0759217355", whatsapp: "0759217355", email: "epicmkt.app@gmail.com", url: "https://epicmkt.app", town: "", supportHours: "" });
    expect(rows.map((r) => r.label)).toEqual(["0759 217 355", "WhatsApp 0759 217 355", "epicmkt.app@gmail.com", "Contact page"]);
    expect(rows[0].href).toBe("tel:+254759217355");
    expect(rows[1].href).toMatch(/^https:\/\/wa\.me\/254759217355/);
    expect(rows[2].href).toBe("mailto:epicmkt.app@gmail.com");
    expect(rows[3].href).toBe("https://epicmkt.app/contact");
  });

  it("uses what the admin saved over the deploy defaults, and every row is a link", () => {
    const rows = contactRows(
      { phone: "0700000000", whatsapp: "", email: "old@x.test", url: "https://epicmkt.app", town: "Kisumu", supportHours: "" },
      { phone: "0711222333", whatsapp: "0711222333", email: "help@epicmkt.test", hours: "Mon to Sat, 8am to 6pm" }
    );
    expect(rows.find((r) => r.key === "phone").href).toBe("tel:+254711222333");
    expect(rows.find((r) => r.key === "email").href).toBe("mailto:help@epicmkt.test");
    expect(rows.find((r) => r.key === "town").href).toMatch(/google\.com\/maps/);
    expect(rows.find((r) => r.key === "hours").href).toBe("https://epicmkt.app/contact");
    expect(rows.every((r) => r.href)).toBe(true);
  });

  it("leaves out anything not set", () => {
    expect(contactRows({ phone: "", whatsapp: "", email: "", url: "", town: "", supportHours: "" })).toEqual([]);
  });

  it("says so when nothing is set up", () => {
    render(<ContactPanel />);
    expect(screen.getByRole("heading", { name: "Contact EpicMKT" })).toBeTruthy();
  });
});
