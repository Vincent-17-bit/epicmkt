// Where a shop may put its pin, and where the map starts, by country.
//
// A Kenyan shop's pin must sit inside Kenya's box (the application form, seller_set_location and this agree: -5..5.5 N, 33.5..42 E). A shop in any other
// country only has to give a real position on Earth: we hold no country outlines, so a pin that is a few kilometres over a border is not something we
// can know, and a wrong pin only affects that shop's own directions. (0, 0) is refused everywhere: it is what an unset position looks like.
export const KENYA_BOX = Object.freeze({ south: -5, north: 5.5, west: 33.5, east: 42 });

const finite = (n) => typeof n === "number" && Number.isFinite(n);

/** true when `pin` ({ lat, lng }) is an acceptable position for a shop in `country` (two letters; Kenya when not given). */
export function isValidPin(pin, country = "KE") {
  if (!pin || !finite(pin.lat) || !finite(pin.lng)) return false;
  if (pin.lat < -90 || pin.lat > 90 || pin.lng < -180 || pin.lng > 180) return false;
  if (pin.lat === 0 && pin.lng === 0) return false;
  if (String(country ?? "KE").toUpperCase() === "KE") {
    return pin.lat >= KENYA_BOX.south && pin.lat <= KENYA_BOX.north && pin.lng >= KENYA_BOX.west && pin.lng <= KENYA_BOX.east;
  }
  return true;
}

// [lat, lng, zoom] to start the map on when the shop has no pin yet.
export const COUNTRY_VIEWS = Object.freeze({
  KE: [0.0236, 37.9062, 6], US: [39.8, -98.6, 4], UG: [1.37, 32.29, 6], TZ: [-6.37, 34.89, 6], RW: [-1.94, 29.87, 8], ET: [9.15, 40.49, 6],
  ZA: [-30.56, 22.94, 5], GB: [54.0, -2.0, 5], CA: [56.1, -106.3, 3], AE: [23.4, 53.8, 6], IN: [20.6, 78.96, 4]
});
export const viewFor = (country) => COUNTRY_VIEWS[String(country ?? "KE").toUpperCase()] ?? [20, 0, 2];

/** The sentence that tells a seller where the pin may go. */
export const pinRule = (country) => (String(country ?? "KE").toUpperCase() === "KE" ? "inside Kenya" : "at your shop's real position");
