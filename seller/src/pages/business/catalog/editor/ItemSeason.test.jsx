import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import ItemSeason, { SEASON_EMPTY } from "./ItemSeason.jsx";

const season = { id: "christmas", name: "Christmas & New Year", endsOn: "2027-01-05", startsOn: "2026-12-01" };
afterEach(cleanup);

describe("ItemSeason", () => {
  it("ticks the item into the season and says when it drops", () => {
    const onChange = vi.fn();
    render(<ItemSeason season={season} value={SEASON_EMPTY} onChange={onChange} />);
    expect(screen.getByText(/drop by themselves/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Part of Christmas & New Year"));
    expect(onChange).toHaveBeenCalledWith({ ...SEASON_EMPTY, tagged: true });
    expect(screen.queryByLabelText(/Free gift with this item/)).toBeNull();
  });

  it("shows the gift fields and how buyers will read the gift once ticked", () => {
    render(<ItemSeason season={season} value={{ ...SEASON_EMPTY, tagged: true, giftTitle: "Free Christmas tree", giftNote: "Buy 2 at KES 200 each" }} onChange={() => {}} />);
    expect(screen.getByLabelText(/Free gift with this item/)).toHaveValue("Free Christmas tree");
    expect(screen.getByLabelText("How buyers see this")).toHaveTextContent("Buy 2 at KES 200 each: Free Christmas tree");
  });

  it("flags a gift name that is too short", () => {
    render(<ItemSeason season={season} value={{ ...SEASON_EMPTY, tagged: true, giftTitle: "x", giftNote: "" }} onChange={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Name the gift in 2 to 60 characters.");
  });

  it("lets the shop pick its own start and end day, or leave both empty for the whole season", () => {
    const onChange = vi.fn();
    const { rerender } = render(<ItemSeason season={season} value={{ ...SEASON_EMPTY, tagged: true }} onChange={onChange} />);
    expect(screen.getByText(/Leave both empty to show it for the whole season/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Show from"), { target: { value: "2027-01-01" } });
    expect(onChange).toHaveBeenCalledWith({ ...SEASON_EMPTY, tagged: true, from: "2027-01-01" });
    rerender(<ItemSeason season={season} value={{ ...SEASON_EMPTY, tagged: true, from: "2027-01-01", until: "2027-01-03" }} onChange={onChange} />);
    expect(screen.getByText("Buyers see it from 2027-01-01 to 2027-01-03, then it drops by itself.")).toBeInTheDocument();
  });

  it("flags a window that is out of order or outside the season", () => {
    render(<ItemSeason season={season} value={{ ...SEASON_EMPTY, tagged: true, from: "2027-01-04", until: "2027-01-02" }} onChange={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Pick a start and an end day inside the season");
  });

  it("says plainly whether the season is live now or starts later", () => {
    const { rerender } = render(<ItemSeason season={season} value={SEASON_EMPTY} onChange={() => {}} />);
    expect(screen.getByText("Christmas & New Year is live now and ends on 2027-01-05.")).toBeInTheDocument();
    rerender(<ItemSeason season={{ ...season, upcoming: true }} value={SEASON_EMPTY} onChange={() => {}} />);
    expect(screen.getByText(/starts on 2026-12-01 and ends on 2027-01-05.*only once the season starts/)).toBeInTheDocument();
  });
});
