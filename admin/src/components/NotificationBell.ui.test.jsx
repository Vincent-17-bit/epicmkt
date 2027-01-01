import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const msg = (id, who, extra = {}) => ({ id, businessId: `b-${who.replace(" ", "")}`, businessName: who, sender: "seller", subject: "Hello", body: `Message ${id}`, createdAt: `2026-10-30T09:0${id}:00Z`, adminReadAt: null, ...extra });

let messages;
let notes;
const unreadMessages = () => messages.filter((m) => m.sender === "seller" && !m.adminReadAt).length;
const api = {
  getUnreadNotificationCount: vi.fn(async () => notes.filter((n) => !n.read).length),
  getNotifications: vi.fn(async () => notes.filter((n) => !n.read).map((n) => ({ ...n }))),
  markNotificationsRead: vi.fn(async (ids) => { notes = notes.map((n) => (!Array.isArray(ids) || ids.includes(n.id) ? { ...n, read: true } : n)); return { ok: true }; }),
  getUnreadMessages: vi.fn(async () => unreadMessages()),
  listMessages: vi.fn(async () => messages.map((m) => ({ ...m }))),
  markMessagesRead: vi.fn(async ({ ids }) => { messages = messages.map((m) => (ids.includes(m.id) ? { ...m, adminReadAt: "2026-10-30T10:00:00Z" } : m)); return ids.length; }),
};
api.sendMessage = vi.fn(async () => ({ sent: 1 }));
vi.mock("../api/index.js", () => ({ api, default: api }));
let mayReply = true;
vi.mock("../hooks/usePermissions.js", () => ({ usePermissions: () => ({ can: () => mayReply, why: () => "Your role cannot send messages." }) }));

const { default: NotificationBell } = await import("./NotificationBell.jsx");

const Where = () => { const l = useLocation(); return <output data-testid="where">{l.pathname}{l.search}</output>; };
const mount = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={["/admin"]}><NotificationBell /><Where /></MemoryRouter>
  </QueryClientProvider>,
);
const openBell = async () => {
  fireEvent.click(await screen.findByRole("button", { name: /^Notifications/ }));
  return screen.findByRole("region", { name: "Notifications" });
};

beforeEach(() => {
  mayReply = true;
  messages = [msg("1", "Shop A"), msg("2", "Shop B"), msg("3", "Shop A", { sender: "admin" })];
  notes = [{ id: "n1", at: "2026-10-30T09:05:00Z", kind: "application_submitted", business_name: "Umoja", data: {}, read: false }];
  Object.values(api).forEach((f) => f.mockClear());
});
afterEach(cleanup);

describe("Notification bell with messages", () => {
  it("counts unread messages and activity together in the button name", async () => {
    mount();
    expect(await screen.findByRole("button", { name: "Notifications, 3 unread" })).toBeInTheDocument();
  });

  it("lists only unread seller messages, newest first, under a Messages heading", async () => {
    mount();
    const panel = await openBell();
    const section = await within(panel).findByRole("region", { name: /^Messages/ });
    const rows = within(section).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Shop B");
    expect(rows[1]).toHaveTextContent("Shop A");
    // It asks for the unread seller messages themselves, not "the newest 1000 of everything" (which hid older unread ones).
    expect(api.listMessages).toHaveBeenCalledWith({ unreadOnly: true, limit: 20 });
  });

  it("pressing a message opens the whole note in the dropdown without leaving or marking it read", async () => {
    mount();
    const panel = await openBell();
    const row = await within(panel).findByRole("button", { name: /^Shop B/ });
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(within(panel).getByText(/Message 2/)).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/admin");
    expect(api.markMessagesRead).not.toHaveBeenCalled();
  });

  it("replies from the dropdown in the same conversation and marks the message read", async () => {
    mount();
    const panel = await openBell();
    fireEvent.click(await within(panel).findByRole("button", { name: /^Shop B/ }));
    fireEvent.click(within(panel).getByRole("button", { name: "Reply" }));
    fireEvent.change(within(panel).getByRole("textbox", { name: "Reply to Shop B" }), { target: { value: "  On it  " } });
    fireEvent.click(within(panel).getByRole("button", { name: /Send/ }));
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith({ parentId: "2", body: "On it" }));
    expect(await within(panel).findByRole("status")).toHaveTextContent("Reply sent to Shop B");
    await waitFor(() => expect(api.markMessagesRead).toHaveBeenCalledWith({ ids: ["2"] }));
  });

  it("does not offer a reply to a role that may not send messages", async () => {
    mayReply = false;
    mount();
    const panel = await openBell();
    fireEvent.click(await within(panel).findByRole("button", { name: /^Shop B/ }));
    expect(within(panel).getByRole("button", { name: "Reply" })).toBeDisabled();
  });

  it("'Open in Messages' goes to that business and marks the message read", async () => {
    mount();
    const panel = await openBell();
    fireEvent.click(await within(panel).findByRole("button", { name: /^Shop B/ }));
    fireEvent.click(within(panel).getByRole("button", { name: "Open in Messages" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/admin/messages?business=b-ShopB&message=2");
    await waitFor(() => expect(api.markMessagesRead).toHaveBeenCalledWith({ ids: ["2"] }));
    expect(screen.queryByRole("region", { name: "Notifications" })).not.toBeInTheDocument();
  });

  it("'Mark as read' clears one message from the bell without leaving the page", async () => {
    mount();
    const panel = await openBell();
    fireEvent.click(await within(panel).findByRole("button", { name: "Mark message from Shop A as read" }));
    await waitFor(() => expect(api.markMessagesRead).toHaveBeenCalledWith({ ids: ["1"] }));
    expect(screen.getByTestId("where")).toHaveTextContent("/admin");
    await waitFor(() => expect(screen.getByRole("button", { name: "Notifications, 2 unread" })).toBeInTheDocument());
  });

  it("'Mark all read' marks both messages and activity", async () => {
    mount();
    const panel = await openBell();
    await within(panel).findByRole("region", { name: /^Messages/ });
    fireEvent.click(within(panel).getByRole("button", { name: /Mark all read/ }));
    await waitFor(() => expect(api.markMessagesRead).toHaveBeenCalledWith({ ids: ["1", "2"] }));
    expect(api.markNotificationsRead).toHaveBeenCalledWith(undefined);
    await waitFor(() => expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument());
  });
});

describe("Notification bell when messages cannot be read", () => {
  it("says so, instead of claiming everything has been read", async () => {
    notes = [];
    api.getUnreadMessages.mockRejectedValueOnce(new Error("offline"));
    mount();
    await waitFor(() => expect(api.getUnreadMessages).toHaveBeenCalled());
    const panel = await openBell();
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Messages could not be read");
    expect(within(panel).queryByText(/all caught up/)).not.toBeInTheDocument();
  });
});
