import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Login from "./Login.jsx";

const open = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><Login /></MemoryRouter>
  </QueryClientProvider>,
);

describe("main landmark", () => {
  it("wraps the sign-in page, and the forgot-password page that replaces it", async () => {
    open();
    expect(screen.getByRole("main")).toContainElement(screen.getByRole("heading", { name: "Seller sign in" }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Forgot password?" }));
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("main")).toContainElement(screen.getByRole("heading", { name: "Reset your password" }));
  });
});
