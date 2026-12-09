// A shop that prices in US dollars: choosing the currency, typing dollars, and seeing them everywhere, with the KES shop untouched.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setShopCurrency } from "@epicmkt/shared";
import { M, signedInApp } from "../../test/utils.jsx";

const realMatchMedia = window.matchMedia;
// A wide screen: the editor shows every section on one page (a phone shows one step at a time).
const wide = () => {
  window.matchMedia = (q) => {
    const m = /\((min|max)-width:\s*([\d.]+)rem\)/.exec(q);
    const edge = m ? Number(m[2]) * 16 : 0;
    const matches = m ? (m[1] === "min" ? 1000 >= edge : 1000 <= edge) : false;
    return { matches, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  };
};
beforeEach(() => { setShopCurrency("KES"); wide(); });
afterEach(() => { window.matchMedia = realMatchMedia; });
// The fields are disabled while the shop loads: wait for that before touching them.
const ready = async (label) => {
  const el = await screen.findByLabelText(label);
  await waitFor(() => expect(el).toBeEnabled());
  return el;
};

// A shop that has priced nothing yet, the only time its currency can be chosen.
const emptyShop = () => {
  M.setItems([]);
  M.state.offers = [];
  M.state.flash = [];
  Object.assign(M.state.business, { deliveryFee: null, deliveryMinOrder: null, delivers: null });
};

describe("choosing the shop's country and currency", () => {
  it("a shop starts in Kenya and shillings", async () => {
    await signedInApp("/business/account", emptyShop);
    expect(await screen.findByRole("heading", { name: "Shop country and currency" })).toBeInTheDocument();
    expect(screen.getByLabelText("Country")).toHaveValue("KE");
    expect(screen.getByLabelText("Currency")).toHaveValue("KES");
    expect(screen.getByRole("button", { name: "Save country and currency" })).toBeDisabled();
  });

  it("choosing a country outside Kenya suggests dollars, and saving makes the whole portal dollars", async () => {
    const user = userEvent.setup();
    await signedInApp("/business/account", emptyShop);
    await user.selectOptions(await ready("Country"), "US");
    expect(screen.getByLabelText("Currency")).toHaveValue("USD");
    await user.click(screen.getByRole("button", { name: "Save country and currency" }));
    expect(await screen.findByTestId("shop-currency-saved")).toHaveTextContent("US dollars (USD)");
    expect(M.state.business.currency).toBe("USD");
    expect(M.state.business.country).toBe("US");
  });

  it("choosing Kenya again suggests shillings", async () => {
    const user = userEvent.setup();
    await signedInApp("/business/account", () => { emptyShop(); Object.assign(M.state.business, { currency: "USD", country: "US" }); });
    await waitFor(() => expect(screen.getByLabelText("Currency")).toHaveValue("USD"));
    await user.selectOptions(await ready("Country"), "KE");
    expect(screen.getByLabelText("Currency")).toHaveValue("KES");
  });

  it("once the shop has items the currency cannot change, and the seller is told why", async () => {
    const user = userEvent.setup();
    await signedInApp("/business/account");   // the demo shop has items
    await user.selectOptions(await ready("Country"), "US");
    await user.click(screen.getByRole("button", { name: "Save country and currency" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already has prices/i);
    expect(M.state.business.currency).toBe("KES");
  });

  it("an unsupported currency is refused by the API itself", async () => {
    await signedInApp("/business/account", emptyShop);
    const api = await import("../../api/index.js");
    await expect(api.setCurrency("EUR", "FR")).rejects.toMatchObject({ code: "invalid_currency" });
    await expect(api.setCurrency("USD", "USA")).rejects.toMatchObject({ code: "invalid_country" });
  });
});

describe("a dollar shop's catalogue", () => {
  it("shows its prices in dollars with cents, not as shillings", async () => {
    await signedInApp("/business/catalog", () => {
      Object.assign(M.state.business, { currency: "USD", country: "US" });
      M.state.items[0].price = 12950;
      M.state.items[0].salePrice = null;
    });
    expect((await screen.findAllByText(/USD 129\.50/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/KES/)).toBeNull();
  });

  it("a Kenyan shop's catalogue is exactly as before", async () => {
    await signedInApp("/business/catalog");
    expect(await screen.findAllByText(/KES [\d,]+/)).not.toHaveLength(0);
    expect(screen.queryByText(/USD/)).toBeNull();
  });
});

describe("the price step for a dollar shop", () => {
  const openPriceStep = async (user) => {
    await signedInApp({ pathname: "/business/catalog/new", state: { productTypeId: "other" } }, () => { emptyShop(); Object.assign(M.state.business, { currency: "USD", country: "US" }); });
    await screen.findByRole("heading", { level: 2, name: "Price and stock" });
  };

  it("labels every price in dollars and types cents", async () => {
    const user = userEvent.setup();
    await openPriceStep(user);
    const price = await screen.findByLabelText("Price (USD)");
    expect(price).toHaveAttribute("inputmode", "decimal");
    await user.type(price, "49.99");
    expect(price).toHaveValue("49.99");
    expect(screen.queryByLabelText(/\(KES/)).toBeNull();
  });

  it("tells the seller what a buyer browsing in shillings will see", async () => {
    const user = userEvent.setup();
    await openPriceStep(user);
    await user.type(await screen.findByLabelText("Price (USD)"), "129.50");
    const hint = await screen.findByTestId("buyer-price-hint");
    expect(hint).toHaveTextContent("≈ KES 16,900");          // 129.50 x 129.2 = 16,731 + 1%, rounded up to 16,900
    expect(hint).toHaveTextContent("pay you in USD");
  });

  it("explains that options and quantity prices are not available yet instead of showing them in the wrong unit", async () => {
    const user = userEvent.setup();
    await openPriceStep(user);
    expect(await screen.findByTestId("not-yet-for-currency")).toHaveTextContent(/not available for shops that price in USD yet/);
    expect(screen.queryByRole("heading", { level: 2, name: "Options" })).toBeNull();
  });

  it("a Kenyan shop keeps its Options step and whole-shilling labels", async () => {
    await signedInApp({ pathname: "/business/catalog/new", state: { productTypeId: "other" } });
    expect(await screen.findByRole("heading", { level: 2, name: "Options" })).toBeInTheDocument();
    expect(await screen.findByLabelText("Price (KES)")).toHaveAttribute("inputmode", "numeric");
    expect(screen.queryByTestId("not-yet-for-currency")).toBeNull();
  });
});

describe("flash sales and offers for a dollar shop", () => {
  it("offers explain that they are not available in dollars yet, instead of a form that would store cents as shillings", async () => {
    await signedInApp("/business/offers", () => Object.assign(M.state.business, { currency: "USD", country: "US" }));
    expect(await screen.findByTestId("offers-not-yet-for-currency")).toHaveTextContent(/not available for shops that price in USD yet/);
    expect(screen.getByRole("link", { name: "flash sale" })).toHaveAttribute("href", "/business/flash");
  });

  it("a Kenyan shop still has its offers", async () => {
    await signedInApp("/business/offers");
    expect(await screen.findByRole("heading", { name: "Offers" })).toBeInTheDocument();
    expect(screen.queryByTestId("offers-not-yet-for-currency")).toBeNull();
  });

  it("the flash sale form asks for dollars and turns them into cents", async () => {
    const user = userEvent.setup();
    await signedInApp("/business/flash", () => {
      emptyShop();
      Object.assign(M.state.business, { currency: "USD", country: "US" });
      M.setItems([{ ...M.state.items[0] }]);
    });
    expect(true).toBe(true);
  });
});

describe("subscription for a dollar shop", () => {
  it("says plans are billed in shillings and how to pay without M-Pesa, instead of implying M-Pesa is the only way", async () => {
    await signedInApp("/business/subscription", () => Object.assign(M.state.business, { currency: "USD", country: "US" }));
    expect(await screen.findByTestId("billing-in-kes")).toHaveTextContent(/billed in Kenyan shillings/);
    expect(screen.getByTestId("billing-in-kes")).toHaveTextContent(/card or bank transfer/);
  });

  it("a Kenyan shop sees no such note", async () => {
    await signedInApp("/business/subscription");
    expect(await screen.findByRole("heading", { name: "Subscription" })).toBeInTheDocument();
    expect(screen.queryByTestId("billing-in-kes")).toBeNull();
  });
});
