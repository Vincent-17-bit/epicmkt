const m = (unit, min, step, rule) => ({ measureUnit: unit, measureMin: min, measureStep: step, ...(rule ? { priceRule: rule } : {}) });

export const MEASURED_OVERRIDES = Object.freeze({
  "hotel-room": { from: "units", x: m("night", 1, 1, "per-duration") },
  "hostel-bed": { from: "units", x: m("night", 1, 1, "per-duration") },
  "property-rental": { from: "units", x: m("month", 1, 1, "per-duration") },
  "commercial-space-rental": { from: "units", x: m("month", 1, 1, "per-duration") },
  "towing-recovery": { from: "none", x: m("km", 1, 1, "per-distance") },
  "passenger-ride": { from: "none", x: m("km", 1, 1, "per-distance") },
  "freight-haulage": { from: "none", x: m("tonne", 0.5, 0.5, "per-distance") },
  "tuition-lessons": { from: "none", x: m("session", 1, 1, "per-visit") },
  "computer-music-classes": { from: "none", x: m("session", 1, 1, "per-visit") },
  "sauna-steam": { from: "none", x: m("session", 1, 1, "per-visit") }
});

export const MEASURED_STEPS = Object.freeze({
  "meat-by-weight": m("kg", 0.25, 0.25),
  produce: m("kg", 0.25, 0.25),
  "rope-wire-by-metre": m("m", 1, 1),
  "laundry-by-weight": m("kg", 1, 1),
  "fabric-by-metre": m("m", 0.5, 0.5),
  "processed-meat": m("kg", 0.25, 0.25),
  "offal-bones": m("kg", 0.25, 0.25),
  fish: m("kg", 0.25, 0.25),
  "mama-mboga-produce": m("kg", 0.25, 0.25),
  "milling-service": m("kg", 1, 1)
});
