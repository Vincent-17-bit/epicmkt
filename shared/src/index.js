export * from "./constants.js";
export * from "./time.js";
export * from "./time/shopTime.js";
export * from "./utils.js";
export * from "./money/currency.js";
export * from "./time/openState.js";
export * from "./catalog/template.js";
export * from "./seller/password.js";
export * from "./seller/media.js";
export * from "./seller/catalogueShare.js";
export * from "./seller/mediaSequence.js";
export * from "./seller/images.js";
export * from "./seller/cloudinarySign.js";
export * from "./seller/proofs.js";
export * from "./seller/exceptions.js";
export * from "./seller/hours.js";
export * from "./seller/flash.js";
export * from "./seller/socials.js";
export * from "./seller/flashOptions.js";   // B15
export * from "./seller/specLibrary.js";
export * from "./money/offers.js";
export * from "./time/availability.js";
export * from "./seller/filters.js";
export * from "./seller/bulk.js";
export * from "./seller/priceTable.js";
export * from "./seller/options.js";
export * from "./seller/importer.js";
export * from "./seller/itemForm.js";
export * from "./money/receipts.js";
export * from "./links/shopLink.js";
export * from "./catalog/similar.js";
export * from "./productType/suggest.js";
export * from "./productType/measureSettings.js";
export * from "./seller/settings.js";
export * from "./seller/limits.js";
export * from "./seller/performance.js";
export * from "./seller/team.js";
export * from "./catalog/variants.js";
export * from "./options/index.js";

// Contract v1 (W0): product types, option/price contracts, validators, lazy fixtures. See docs/contracts/.
export * from "./contracts/index.js";

// Scale framework (A02, Wave 1). The Contract v1 functions are generic names (parse, format, compare), so they live under `scales`;
// the unambiguous ones are also exported flat. Module path for the full API: shared/src/scales/index.js
export * as scales from "./scales/index.js";
export { sizeKey, validateAxisValues, registerScale, defineScale, listScales } from "./scales/index.js";

// A18: open values dictionary (typed material, colour, brand). normalizeValueKey is the one canonical key function.
export * from "./openValues.js";

// Selling restrictions and type requests (A08).
export * from "./types/restrictions.js";
export * from "./types/validate.js";

// A05: size charts and shoe conversion (convertShoe, cleanShoeConversion, shoeChartFrom, shoeTable, pickSizeChart, SEED_SIZE_CHARTS).
export * from "./catalog/sizeCharts.js";

// Sizes 1.9: size chart unit conversion (cm / in), shared by the buyer modal and the admin editor.
export { canToggleUnit, chartInUnit, convertCell, convertLength, matchRow, measurementColumns } from "./catalog/chartUnits.js";
// Pricing core: price per combination, flash, offers and sale (integer money). priceFor, itemPriceBounds, priceMin, priceMax, lineTotal.
// The one-item range helper is exported as itemPriceBounds: `priceBounds(items)` already exists in seller/filters.js (the catalog's list-wide
// price slider), and an explicit export here would silently shadow it.
export { priceFor, priceBounds as itemPriceBounds, priceMin, priceMax } from "./pricing.js";
export { lineTotal, sumTotals } from "./pricing/money.js";

// Measured quantity (units | measure | none): normalizeQuantity, checkQuantity, quantityRules, measuredLine, measureTotal.
export { QUANTITY_MODES, quantityModeOf, quantityRules, checkQuantity, normalizeQuantity, parseAmount } from "./catalog/quantity.js";
export { measureTotal, measuredMessage, measuredLine, amountText, formatAmount, perUnitText } from "./pricing/measure.js";

// Quantity tier pricing.
export * from "./pricing/tiers.js";

// Flash sale per combination.
export * from "./flash/validateFlashVariants.js";

// Specification rules engine (5.2): specIssues, GENERIC_GOODS_TEMPLATE, checkSpecRows.
export * from "./specRules/index.js";

// A17: 3D data, media roles and signed upload tickets (MEDIA3D, TICKET_KINDS, checkTicketRequest, inspectGlb, buildView3d, resolveMedia3d).
export * from "./media3d.js";

// Product relations ("goes with") and related ranking (Prompt 8.1)
export * from "./related/index.js";

// Prompt 11.5: per-plan limits and feature switches for options, 3D, recommend, delivery and demand.
export * from "./money/planLimits.js";

export * from "./delivery/delivery.js";
export * from "./delivery/shipping.js";
// Which ways a buyer can get an item (delivery, overseas, pickup), for the icons on a product card.
export * from "./delivery/fulfilment.js";
// Item page sections the seller sets: delivery for one item, notes, picture gallery, "From the brand", "What's included" names (migration 0138).
export * from "./item/page.js";
export * from "./money/demand.js";
export * from "./money/unitPrice.js";   // A21
export * from "./catalog/mergeItems.js";   // A21
export * from "./catalog/browse.js";   // A23

// Product search: Amazon-style results with per-kind filters (search page).
export * from "./search/index.js";
export * from "./productInfo/index.js";
export * from "./images/zoomSettings.js";
export * from "./catalog/seasons.js";
export * from "./productType/registry.js";
export * from "./links/shareLinks.js";
export * from "./item/worksWith.js";
export * from "./item/worksWithTypes.js";
