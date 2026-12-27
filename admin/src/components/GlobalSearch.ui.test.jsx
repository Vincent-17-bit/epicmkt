import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import GlobalSearch from "./GlobalSearch.jsx";

afterEach(cleanup);

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <GlobalSearch />
        <input aria-label="Another field" />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("the header search keys", () => {
  const box = () => screen.getByRole("combobox", { name: "Search everything" });

  it("jumps to the search on / and on Ctrl+K", () => {
    show();
    fireEvent.keyDown(document.body, { key: "/" });
    expect(document.activeElement).toBe(box());
    box().blur();
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(document.activeElement).toBe(box());
  });

  it("leaves / alone while something else is being typed", () => {
    show();
    const other = screen.getByRole("textbox", { name: "Another field" });
    other.focus();
    fireEvent.keyDown(other, { key: "/" });
    expect(document.activeElement).toBe(other);
  });
});
