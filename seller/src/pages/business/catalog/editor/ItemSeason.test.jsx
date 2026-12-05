import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import ItemSeason, { SEASON_EMPTY } from "./ItemSeason.jsx";

const season = { id: "christmas", name: "Christmas & New Year", endsOn: "2027-01-05" };
afterEach(cleanup);

describe("ItemSeason", () => {
  it("ticks the item into the season and says when it drops", () => {
    const onChange = vi.fn();
    render(<ItemSeason season={season} value={SEASON_EMPTY} onChange={onChange} />);
    expect(screen.getByText(/drops by itself/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Part of Christmas & New Year"));
    expect(onChange).toHaveBeenCalledWith({ tagged: true, giftTitle: "", giftNote: "" });
    expect(screen.queryByLabelText(/Free gift with this item/)).toBeNull();
  });

  it("shows the gift fields and how buyers will read the gift once ticked", () => {
    render(<ItemSeason season={season} value={{ tagged: true, giftTitle: "Free Christmas tree", giftNote: "Buy 2 at KES 200 each" }} onChange={() => {}} />);
    expect(screen.getByLabelText(/Free gift with this item/)).toHaveValue("Free Christmas tree");
    expect(screen.getByLabelText("How buyers see this")).toHaveTextContent("Buy 2 at KES 200 each: Free Christmas tree");
  });

  it("flags a gift name that is too short", () => {
    render(<ItemSeason season={season} value={{ tagged: true, giftTitle: "x", giftNote: "" }} onChange={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Name the gift in 2 to 60 characters.");
  });
});
