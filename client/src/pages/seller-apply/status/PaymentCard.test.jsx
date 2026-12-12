import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import PaymentCard from "./PaymentCard.jsx";

const OTHER = { title: "Pay by bank transfer", instructions: "Bank: Example Bank\nIBAN: GB00 EXAMPLE", url: "https://pay.example.com/x" };
const app = (phone, other = OTHER) => ({
  status: "approved",
  phone,
  referenceNo: "EPM-2026-ABCDEF",
  payment: { method: "paybill", number: "123456", account: "EPM-2026-ABCDEF", amount: 500, received: 0, balance: 500, maxMonths: 12, stk: false, other }
});

describe("payment card for sellers anywhere", () => {
  it("shows a seller outside Kenya the other way to pay, and no M-Pesa steps", () => {
    render(<PaymentCard app={app("+447911123456")} session="s" onDone={() => {}} />);
    expect(screen.getByRole("heading", { name: "Pay your listing fee" })).toBeInTheDocument();
    expect(screen.getByText(/IBAN: GB00 EXAMPLE/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the payment page" })).toHaveAttribute("href", "https://pay.example.com/x");
    expect(screen.queryByText(/M-Pesa/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Paybill/i)).not.toBeInTheDocument();
  });

  it("keeps M-Pesa for a Kenyan number and still offers the other way", () => {
    render(<PaymentCard app={app("+254712345678")} session="s" onDone={() => {}} />);
    expect(screen.getByText(/Business number:/)).toBeInTheDocument();
    expect(screen.getByText(/IBAN: GB00 EXAMPLE/)).toBeInTheDocument();
  });

  it("falls back to M-Pesa details when no other way is configured, and says details are coming when nothing is", () => {
    const { unmount } = render(<PaymentCard app={app("+447911123456", null)} session="s" onDone={() => {}} />);
    expect(screen.getByText(/Business number:/)).toBeInTheDocument();
    unmount();
    const none = app("+447911123456", null);
    none.payment.method = null;
    render(<PaymentCard app={none} session="s" onDone={() => {}} />);
    expect(screen.getByText(/payment details by SMS and email/)).toBeInTheDocument();
  });
});
