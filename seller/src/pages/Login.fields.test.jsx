import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as api from "../api/index.js";
import Login from "./Login.jsx";

describe("sign in with a field left empty", () => {
  it.each([
    ["", "", "Enter your Seller ID or email.", "sid"],
    ["ES123456", "", "Enter your password.", "pw"],
  ])("does not call the server (%o, %o)", (id, pw, message, focused) => {
    const login = vi.spyOn(api, "login");
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Login /></MemoryRouter></QueryClientProvider>);
    fireEvent.change(document.getElementById("sid"), { target: { value: id } });
    fireEvent.change(document.getElementById("pw"), { target: { value: pw } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(document.activeElement.id).toBe(focused);
    expect(login).not.toHaveBeenCalled();
    login.mockRestore();
  });
});
