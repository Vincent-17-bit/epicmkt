import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkGift, checkItemWindow, checkSeason, cleanGift, seasonDaysLeft, seasonIsLive } from "./seasons.js";

const s = { name: "Christmas", startsOn: "2026-12-01", endsOn: "2027-01-05", enabled: true, headline: "h", subline: "s" };
describe("seasons", () => {
  it("is live only when on and inside its dates", () => {
    assert.equal(seasonIsLive(s, "2026-12-05"), true);
    assert.equal(seasonIsLive(s, "2027-01-06"), false);
    assert.equal(seasonIsLive({ ...s, enabled: false }, "2026-12-05"), false);
  });
  it("counts days left including the last day", () => {
    assert.equal(seasonDaysLeft(s, "2027-01-05"), 1);
    assert.equal(seasonDaysLeft(s, "2026-12-05"), 32);
    assert.equal(seasonDaysLeft(s, "2027-02-01"), 0);
  });
  it("names the problem with a season form", () => {
    assert.equal(checkSeason(s), null);
    assert.equal(checkSeason({ ...s, endsOn: "2026-11-01" }), "invalid_dates");
    assert.equal(checkSeason({ ...s, name: "x" }), "invalid_season_name");
    assert.equal(checkSeason({ ...s, subline: "x".repeat(201) }), "season_text_too_long");
  });
  it("cleans and checks a gift", () => {
    assert.deepEqual(cleanGift("  Free tree ", " note "), { giftTitle: "Free tree", giftNote: "note" });
    assert.deepEqual(cleanGift("", "orphan note"), { giftTitle: "", giftNote: "" });
    assert.equal(checkGift("x", ""), "invalid_gift_title");
    assert.equal(checkGift("Free tree", "n".repeat(161)), "invalid_gift_note");
    assert.equal(checkGift("", ""), null);
  });
});

describe("checkItemWindow", () => {
 it("is both empty, or both set in order inside the season and not over", () => {
  const season = { startsOn: "2026-12-01", endsOn: "2027-01-05" };
  assert.equal(checkItemWindow(season, "", "", "2026-12-06"), null);
  assert.equal(checkItemWindow(season, "2026-12-10", "2026-12-20", "2026-12-06"), null);
  assert.equal(checkItemWindow(season, "2026-12-10", "", "2026-12-06"), "invalid_item_window");
  assert.equal(checkItemWindow(season, "2026-12-20", "2026-12-10", "2026-12-06"), "invalid_item_window");
  assert.equal(checkItemWindow(season, "2026-11-20", "2026-12-10", "2026-12-06"), "invalid_item_window");
  assert.equal(checkItemWindow(season, "2026-12-02", "2026-12-04", "2026-12-06"), "invalid_item_window");
 });
});
