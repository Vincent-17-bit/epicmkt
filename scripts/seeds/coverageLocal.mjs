import { ax, b, c, rec, req, t, type } from "./lib.mjs";

export const COVERAGE_LOCAL = [
  type("loose-cereals-pulses", "Loose cereals, pulses and flour", {
    dept: "food-drink", cats: ["posho-mill-cereals", "supermarket-minimart"], qty: "measure",
    axes: [ax("grain", "Product", { display: "text-card", values: ["Maize", "Maize flour", "Wheat flour", "Rice", "Beans", "Green grams", "Pigeon peas", "Lentils", "Millet", "Sorghum", "Cowpeas", "Groundnuts"] })],
    rows: [req(c("price-unit", "Price unit", ["Per kg"])), rec(c("grade", "Grade", ["Grade 1", "Grade 2", "Mixed"])), rec(t("origin", "Origin")), rec(t("packed-on", "Milled or packed on")), rec(b("cleaned", "Cleaned and sorted"))],
    x: { open: ["grain"], measureUnit: "kg", measureMin: 0.5, measureStep: 0.5 }
  }),
  type("water-by-litre", "Water sold by the litre", {
    dept: "water-energy", cats: ["water-refill"], qty: "measure",
    axes: [ax("fill", "How it is filled", { values: ["Refill (bring your container)", "Delivered"] })],
    rows: [req(c("water-type", "Water type", ["Purified", "Borehole", "Spring"])), req(c("price-unit", "Price unit", ["Per litre"])), rec(t("treatment-method", "Treatment method")), rec(t("quality-test", "Quality test"))],
    x: { measureUnit: "L", measureMin: 5, measureStep: 5 }
  })
];
