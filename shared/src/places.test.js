import { test } from "node:test";
import assert from "node:assert/strict";
import { COUNTRY_VIEWS, KENYA_BOX, isValidPin, pinRule, viewFor } from "./places.js";

test("a Kenyan shop's pin must be inside Kenya's box, exactly as before", () => {
  assert.equal(isValidPin({ lat: -1.2921, lng: 36.8219 }), true);                // Nairobi, and Kenya is the default
  assert.equal(isValidPin({ lat: -1.2921, lng: 36.8219 }, "KE"), true);
  assert.equal(isValidPin({ lat: 41.8781, lng: -87.6298 }, "KE"), false);        // Chicago is not Kenya
  assert.equal(isValidPin({ lat: -5.0001, lng: 36 }, "ke"), false);
  for (const edge of [{ lat: KENYA_BOX.south, lng: 36 }, { lat: KENYA_BOX.north, lng: 36 }, { lat: 0.5, lng: KENYA_BOX.west }, { lat: 0.5, lng: KENYA_BOX.east }]) assert.equal(isValidPin(edge), true);
});

test("a shop anywhere else only needs a real position on Earth", () => {
  assert.equal(isValidPin({ lat: 41.8781, lng: -87.6298 }, "US"), true);          // Chicago
  assert.equal(isValidPin({ lat: -6.7924, lng: 39.2083 }, "TZ"), true);
  assert.equal(isValidPin({ lat: 0.3476, lng: 32.5825 }, "UG"), true);
  assert.equal(isValidPin({ lat: 91, lng: 0.5 }, "US"), false);
  assert.equal(isValidPin({ lat: 10, lng: 181 }, "US"), false);
  assert.equal(isValidPin({ lat: -90, lng: -180 }, "US"), true);
});

test("an unset position is never a pin, in any country", () => {
  for (const country of ["KE", "US"]) {
    assert.equal(isValidPin({ lat: 0, lng: 0 }, country), false);
    assert.equal(isValidPin(null, country), false);
    assert.equal(isValidPin(undefined, country), false);
    assert.equal(isValidPin({ lat: NaN, lng: 5 }, country), false);
    assert.equal(isValidPin({ lat: "1", lng: "2" }, country), false);
    assert.equal(isValidPin({ lat: Infinity, lng: 5 }, country), false);
  }
});

test("the map starts on the shop's country, and on the world for one we have not listed", () => {
  assert.deepEqual(viewFor("KE"), COUNTRY_VIEWS.KE);
  assert.deepEqual(viewFor("us"), COUNTRY_VIEWS.US);
  assert.deepEqual(viewFor("ZZ"), [20, 0, 2]);
  assert.deepEqual(viewFor(), COUNTRY_VIEWS.KE);
  assert.equal(pinRule("KE"), "inside Kenya");
  assert.equal(pinRule("US"), "at your shop's real position");
});
