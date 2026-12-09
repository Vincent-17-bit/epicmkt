import { useState } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { configureAxe } from "vitest-axe";
import { emptyItemForm } from "@epicmkt/shared";
import PriceSection from "./PriceSection.jsx";

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });
const beans = { id: "beans", measure: { unit: "kg", min: 0.5, step: 0.5 } };

function Harness({ type = beans, start = {} }) {
  const [form, setForm] = useState({ ...emptyItemForm(), name: "Beans", price: "800", ...start });
  // The price section reads the exchange rates (for a dollar shop's preview), so it needs a query client.
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PriceSection form={form} patch={(k, v) => setForm((f) => ({ ...f, [k]: v }))} errors={{}} focusOn={() => {}} type={type} />
    </QueryClientProvider>
  );
}

describe("price section of a measured type", () => {
  it("shows the unit from the type, read-only, and the optional minimum and step", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const unit = screen.getByLabelText("Unit");
    expect(unit).toHaveValue("per kg");
    expect(unit).toHaveAttribute("readonly");
    await user.type(unit, "x");
    expect(unit).toHaveValue("per kg");
    expect(screen.getByLabelText(/Smallest amount/)).toHaveAttribute("placeholder", "0.5");
    await user.type(screen.getByLabelText(/Step/), "1");
    expect(screen.getByLabelText(/Step/)).toHaveValue("1");
  });

  it("names an old free-text unit and says it changes on save", () => {
    render(<Harness start={{ unit: "Kilo" }} />);
    expect(screen.getByText(/Customers see “Kilo” until you save/)).toBeInTheDocument();
  });

  it("other types keep the typed unit field and have no minimum or step", () => {
    render(<Harness type={null} />);
    expect(screen.getByLabelText(/Unit \(optional/)).not.toHaveAttribute("readonly");
    expect(screen.queryByLabelText(/Smallest amount/)).not.toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Harness />);
    expect((await axe(container)).violations).toEqual([]);
  });
});
