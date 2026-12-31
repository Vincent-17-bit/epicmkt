import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { mountApp } from "../test/mountApp.jsx";
import { listBusinesses } from "../api/mock.js";

beforeEach(() => { localStorage.clear(); window.innerWidth = 1440; });
afterEach(cleanup);

describe("correcting a sent message", () => {
  it("puts the text back in the box and updates the same message", async () => {
    const user = userEvent.setup();
    mountApp("/admin/messages", "light");
    await user.click((await screen.findAllByTestId("conversation-row"))[0]);
    await user.type(await screen.findByRole("textbox", { name: /^(Reply|Message)$/ }), "Pleese pay");
    await user.click(screen.getByRole("button", { name: /^Send$/ }));
    const sent = (await screen.findByText("Pleese pay", { selector: "li p" })).closest("li");
    const before = screen.getAllByTestId("thread-message").length;
    await user.click(within(sent).getByRole("button", { name: "Edit message" }));
    const box = screen.getByRole("textbox", { name: /^(Reply|Message)$/ });
    expect(box).toHaveValue("Pleese pay");
    await user.clear(box);
    await user.type(box, "Please pay");
    await user.click(screen.getByRole("button", { name: /^Send$/ }));
    await waitFor(() => expect(within(sent).getByText("Please pay")).toBeInTheDocument());
    expect(within(sent).getByText("edited")).toBeInTheDocument();
    expect(screen.getAllByTestId("thread-message")).toHaveLength(before);
  });
});

describe("opening a shop from another page", () => {
  it("starts the message with the text the link carried", async () => {
    const { rows } = await listBusinesses({ pageSize: 10 });
    mountApp(`/admin/messages?business=${rows[5].id}&draft=Please%20add%20size%2043`, "light"); // a shop with no messages yet
    expect(await screen.findByRole("textbox", { name: /^(Reply|Message)$/ })).toHaveValue("Please add size 43");
  });
});
