import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import useFieldMessages from "./useFieldMessages.js";

function Form({ onSubmit }) {
  useFieldMessages();
  return (
    <form onSubmit={onSubmit}>
      <label>Days<input type="number" min="0" defaultValue="1" /></label>
      <label>Name<input required /></label>
      <button type="submit">Save</button>
    </form>
  );
}

describe("field messages", () => {
  it("says what is wrong under the field and clears when it is put right", () => {
    render(<Form />);
    const days = screen.getByLabelText("Days");
    fireEvent.input(days, { target: { value: "-5" } });
    fireEvent.focusOut(days);
    expect(screen.getByText("Enter 0 or more.")).toBeInTheDocument();
    expect(days).toHaveAttribute("aria-invalid", "true");
    fireEvent.input(days, { target: { value: "3" } });
    expect(screen.queryByText("Enter 0 or more.")).not.toBeInTheDocument();
    expect(days).not.toHaveAttribute("aria-invalid");
  });

  it("marks empty required fields on send, and nothing is sent", () => {
    const onSubmit = vi.fn();
    render(<Form onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Fill in this field.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
