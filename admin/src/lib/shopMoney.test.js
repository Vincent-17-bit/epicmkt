import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { resetCurrencyForTests, setKesPerUsd } from "@epicmkt/shared";
import { currencyOfShop, itemMoney, moneyOf, setShopCurrencies } from "./shopMoney.js";
import { resetAdminViewForTests, setAdminView } from "./displayCurrency.js";

afterEach(() => {
  resetCurrencyForTests();
  resetAdminViewForTests();
  setShopCurrencies(new Map());
});

describe("item amounts in the admin", () => {
  it("read in each shop's own currency by default, as saved", () => {
    assert.equal(moneyOf(10.5, "USD"), "USD 10.50");
    assert.equal(moneyOf(10, "USD"), "USD 10.00");
    assert.equal(moneyOf(1500, "KES"), "KES 1,500");
    assert.equal(moneyOf(null, "USD"), "");
    assert.equal(moneyOf(null, "USD", { empty: "–" }), "–");
    assert.equal(moneyOf("abc", "USD", { invalid: "?" }), "?");
  });

  it("convert to KES for every shop when KES is chosen", () => {
    setKesPerUsd(130);
    setAdminView("KES");
    assert.equal(moneyOf(10, "USD"), "KES 1,300");
    assert.equal(moneyOf(10.5, "USD"), "KES 1,365");
    assert.equal(moneyOf(1500, "KES"), "KES 1,500");
  });

  it("convert to USD for every shop when USD is chosen", () => {
    setKesPerUsd(130);
    setAdminView("USD");
    assert.equal(moneyOf(1300, "KES"), "USD 10.00");
    assert.equal(moneyOf(10.5, "USD"), "USD 10.50");
    assert.equal(moneyOf(1, "KES"), "USD 0.01");
  });

  it("find the shop's currency from the loaded map", () => {
    setShopCurrencies(new Map([["a", "USD"], ["b", "KES"]]));
    setKesPerUsd(130);
    assert.equal(currencyOfShop("a"), "USD");
    assert.equal(itemMoney(10, "a"), "USD 10.00");
    assert.equal(itemMoney(1500, "b"), "KES 1,500");
    assert.equal(itemMoney(1500, "unknown"), "KES 1,500");
    setAdminView("KES");
    assert.equal(itemMoney(10, "a"), "KES 1,300");
  });
});
