import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { mountApp } from "../test/mountApp.jsx";

beforeEach(() => { localStorage.clear(); window.innerWidth = 1440; });
afterEach(cleanup);

const open = async (tab) => {
  mountApp("/admin/content");
  await screen.findByRole("heading", { name: "Content" });
  const user = userEvent.setup();
  if (tab) await user.click(await screen.findByRole("tab", { name: tab }));
  return user;
};

describe("Content page", () => {
  it("is in the navigation for the owner", async () => {
    await open();
    expect(await screen.findByRole("link", { name: "Content" })).toHaveAttribute("href", "/admin/content");
  });

  it("legal: needs a reason, saves a NEW version and keeps the old one, and refuses an unchanged text", async () => {
    const user = await open();
    const title = await screen.findByLabelText("Title");
    await waitFor(() => expect(title).toHaveValue("Terms of Service"));
    const save = screen.getByRole("button", { name: "Save as a new version" });
    expect(save).toBeDisabled(); // no reason yet
    const versionsBefore = within(screen.getByRole("list", { name: "Versions" })).getAllByRole("listitem").length;
    await user.type(screen.getByLabelText("Text"), "\n\nAn extra paragraph for the new version.");
    await user.type(screen.getByLabelText("Reason for this change"), "Added a paragraph");
    await user.click(save);
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Versions" })).getAllByRole("listitem")).toHaveLength(versionsBefore + 1));
    const today = new Date().toISOString().slice(0, 10);
    expect(screen.getAllByText(new RegExp(`^${today}\\.\\d+$`), { selector: "strong" }).length).toBeGreaterThan(0);
    // unchanged text is refused
    await user.type(screen.getByLabelText("Reason for this change"), "Saving again");
    await user.click(screen.getByRole("button", { name: "Save as a new version" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing changed from the latest version");
  });

  it("legal: a language with no text starts from the default language and says so", async () => {
    const user = await open();
    await user.selectOptions(await screen.findByLabelText("Language"), "sw");
    expect(await screen.findByText(/No text in this language or region yet\. Started from the en text/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Terms of Service"));
  });

  it("FAQs: a change needs a reason; add, reorder and delete work", async () => {
    const user = await open("FAQs");
    const list = await screen.findByRole("list", { name: "Questions" });
    await waitFor(() => expect(within(list).getAllByRole("listitem").length).toBeGreaterThanOrEqual(2));
    // no reason: refused with a message
    await user.click(screen.getByRole("button", { name: /^Delete: Is it free to search\?/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Write a reason");
    await user.type(screen.getByLabelText("Reason for changes"), "Tidying the list");
    // add
    await user.click(screen.getByRole("button", { name: "Add a question" }));
    await user.selectOptions(screen.getByLabelText("Group"), "shoppers");
    await user.type(screen.getByLabelText("Question"), "Can I pay by card?");
    await user.type(screen.getByLabelText("Answer"), "Agree payment with the business.");
    await user.click(screen.getByRole("button", { name: "Save question" }));
    expect(await screen.findByText("Can I pay by card?")).toBeInTheDocument();
    // move it up
    await user.click(screen.getByRole("button", { name: "Move up: Can I pay by card?" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Questions" })).getAllByRole("listitem")[1]).toHaveTextContent("Can I pay by card?"));
    // delete
    await user.click(screen.getByRole("button", { name: "Delete: Can I pay by card?" }));
    await waitFor(() => expect(screen.queryByText("Can I pay by card?")).toBeNull());
  });

  it("FAQs: a half-filled link is refused with a readable message", async () => {
    const user = await open("FAQs");
    await within(await screen.findByRole("list", { name: "Questions" })).findAllByRole("listitem");
    await user.type(screen.getByLabelText("Reason for changes"), "Adding a link");
    await user.click(screen.getByRole("button", { name: "Add a question" }));
    await user.selectOptions(screen.getByLabelText("Group"), "shoppers");
    await user.type(screen.getByLabelText("Question"), "Where is the guide?");
    await user.type(screen.getByLabelText("Answer"), "On the guide page.");
    await user.type(screen.getByLabelText("Link address (optional)"), "/seller-guide");
    await user.click(screen.getByRole("button", { name: "Save question" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A link needs both an address and a label");
  });

  it("support: international phones only, extra channels, and opening hours that name their time zone", async () => {
    const user = await open("Support contacts");
    const phone = await screen.findByLabelText("Phone");
    await waitFor(() => expect(phone).toHaveValue("+254700000000"));
    await user.type(screen.getByLabelText("Reason for this change"), "Fixing the number");
    await user.clear(phone);
    await user.type(phone, "0700000001");
    await user.click(screen.getByRole("button", { name: "Save contacts" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("must be international");
    await user.clear(phone);
    await user.type(phone, "+447911123456");
    await user.click(screen.getByRole("button", { name: "Add a channel" }));
    await user.selectOptions(screen.getByLabelText("Type"), "telegram");
    await user.type(screen.getByLabelText("Value"), "@epicmkt_help");
    await user.selectOptions(screen.getByLabelText("Time zone"), "Europe/London");
    await user.click(screen.getByRole("button", { name: "Save contacts" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    await waitFor(() => expect(screen.getByLabelText("Phone")).toHaveValue("+447911123456"));
    expect(screen.getByLabelText("Time zone")).toHaveValue("Europe/London");
  });
});
