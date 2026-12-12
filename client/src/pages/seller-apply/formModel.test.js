import { describe, it, expect } from "vitest";
import { crossChecks, emptyValues, validateAll, STEPS } from "./formModel.js";
import { ID_ORDER, ID_TYPES, idNumberError } from "./idTypes.js";

const base = () => {
  const v = emptyValues();
  v.owner = { fullName: "", idType: "passport", idCountry: "", idNumber: "12" };
  return v;
};

describe("idNumberError", () => {
  it("accepts any plausible number, whatever the country", () => {
    for (const n of ["12345678", "T22000129", "D123-4567-8901", "784 1990 1234567 1", "ab123456"]) expect(idNumberError("passport", n), n).toBe("");
  });

  it("rejects a blank or implausible number", () => {
    expect(idNumberError("national_id", "  ")).toBe("Enter your ID number");
    expect(idNumberError("national_id", "A1")).toMatch(/4 to 30/);
    expect(idNumberError("national_id", "x".repeat(31))).toMatch(/4 to 30/);
  });
});

describe("ID types", () => {
  it("offers a passport, national ID card, driver's licence and residence permit, and nothing country-specific", () => {
    expect(ID_ORDER).toEqual(["passport", "national_id", "drivers_licence", "residence_permit"]);
    expect(JSON.stringify(ID_TYPES)).not.toMatch(/maisha|kenya/i);
  });

  it("asks for the back only of the card-style documents", () => {
    expect(ID_TYPES.passport.hasBack).toBe(false);
    for (const k of ["national_id", "drivers_licence", "residence_permit"]) expect(ID_TYPES[k].hasBack).toBe(true);
  });
});

describe("steps", () => {
  it("is four steps, with documents on the steps they belong to", () => {
    expect(STEPS.map((s) => s.id)).toEqual(["business", "you", "place", "send"]);
    expect(STEPS[1].docs("You")).toBe(true);
    expect(STEPS[2].docs("You")).toBe(false);
    expect(STEPS[2].docs("Business")).toBe(true);
  });
});

describe("validateAll", () => {
  it("shows a wrong ID number together with the other missing fields, not after them", () => {
    const errors = validateAll(base(), null);
    expect(errors.owner.fullName.message).toBeTruthy();
    expect(errors.owner.idNumber.message).toMatch(/4 to 30/);
    expect(errors.owner.idCountry.message).toBeTruthy();
    expect(errors.location.country.message).toBeTruthy();
    expect(errors.email.message).toBeTruthy();
  });

  it("asks for no permit, tax number or registration", () => {
    const paths = crossChecks(base()).map(([p]) => p);
    expect(paths).toEqual(["owner.idNumber"]);
  });
});
