import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import ItemSeason, { SEASON_EMPTY } from "./ItemSeason.jsx";

const season = { id: "christmas", theme: "christmas", name: "Christmas & New Year", endsOn: "2027-01-05", startsOn: "2026-12-01" };
const on = { ...SEASON_EMPTY, tagged: true };
afterEach(cleanup);

describe("ItemSeason", () => {
  it("is one clear switch, off by default, with nothing else to fill in", () => {
    const onChange = vi.fn();
    render(<ItemSeason season={season} value={SEASON_EMPTY} onChange={onChange} />);
    expect(screen.getByText("Nothing changes for this item.", { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(/When should it show/)).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: /Add this item to Christmas & New Year/ }));
    expect(onChange).toHaveBeenCalledWith({ ...SEASON_EMPTY, tagged: true });
    expect(screen.getByText(/drop by themselves/)).toBeInTheDocument();
  });

  it("says plainly whether the season is live now or starts later", () => {
    const { rerender } = render(<ItemSeason season={season} value={SEASON_EMPTY} onChange={() => {}} />);
    expect(screen.getByText("Live now · ends 5 Jan 2027")).toBeInTheDocument();
    rerender(<ItemSeason season={{ ...season, upcoming: true }} value={SEASON_EMPTY} onChange={() => {}} />);
    expect(screen.getByText("Starts 1 Dec 2026")).toBeInTheDocument();
  });

  it("offers the whole season or the shop's own dates, filling in valid dates when it picks its own", () => {
    const onChange = vi.fn();
    render(<ItemSeason season={{ ...season, startsOn: "2026-12-01" }} value={on} onChange={onChange} />);
    expect(screen.getByRole("radio", { name: /The whole season/ })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /My own dates/ }));
    const next = onChange.mock.calls[0][0];
    expect(next.until).toBe("2027-01-05");
    expect(next.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("shows the shop's dates in words and drops them for the whole season", () => {
    // Fixed day: the wording changes once the window below is in the past.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T09:00:00+03:00"));
    const onChange = vi.fn();
    render(<ItemSeason season={season} value={{ ...on, from: "2026-12-20", until: "2026-12-26" }} onChange={onChange} />);
    expect(screen.getByText(/Buyers see it from 20 Dec 2026 to 26 Dec 2026, then it drops by itself/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /The whole season/ }));
    expect(onChange).toHaveBeenCalledWith({ ...on, from: "", until: "" });
    vi.useRealTimers();
  });

  it("flags a window that is out of order", () => {
    render(<ItemSeason season={season} value={{ ...on, from: "2027-01-04", until: "2027-01-02" }} onChange={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Pick a start and an end day inside the season");
  });

  it("opens the gift fields with its own switch and shows how buyers read the gift", () => {
    const { rerender } = render(<ItemSeason season={season} value={on} onChange={() => {}} />);
    expect(screen.queryByLabelText(/What is the gift/)).toBeNull();
    rerender(<ItemSeason season={season} value={{ ...on, giftTitle: "Free Christmas tree", giftNote: "Buy 2 at KES 200 each" }} onChange={() => {}} />);
    expect(screen.getByLabelText(/What is the gift/)).toHaveValue("Free Christmas tree");
    expect(within(screen.getByLabelText("How buyers see this")).getByText(/Buy 2 at KES 200 each: Free Christmas tree/)).toBeInTheDocument();
  });

  it("clears the gift when its switch goes off, and flags a gift name that is too short", () => {
    const onChange = vi.fn();
    const { rerender } = render(<ItemSeason season={season} value={{ ...on, giftTitle: "Free tree", giftNote: "x" }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch", { name: /Give a free gift/ }));
    expect(onChange).toHaveBeenCalledWith({ ...on, giftTitle: "", giftNote: "" });
    rerender(<ItemSeason season={season} value={{ ...on, giftTitle: "x" }} onChange={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Name the gift in 2 to 60 characters.");
  });
});
