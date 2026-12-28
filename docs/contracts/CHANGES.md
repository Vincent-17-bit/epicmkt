# Contract changes (append-only)

Every change to a contract (types, validators, fixtures, API names or payloads under `shared/src/contracts/`, and the mock API that serves
them) is logged here. **Append only:** add your entry at the bottom, never edit, reorder or delete an earlier one. To correct an entry, add a
new one that says what it corrects. On a merge conflict keep both sides.

Entry format:

```
## <YYYY-MM-DD> <ID>: <one-line summary>
- Contract: v<N>
- Lane / author:
- What changed:
- Why:
- Who must act: (lane and what, or "nobody")
- Request files: (docs/requests/..., or "none")
```

---

## 2026-11-05 W0: Contract v1 created, 14 fixtures, mock API serves them, test scripts use globs

- Contract: v1 (first version)
- Lane / author: Wave 0, staff engineer (contracts and tooling)
- What changed:
  - New `shared/src/contracts/`: JSDoc typedefs (`types.js`), the 13 product types (`productTypes.js`), validators (`validators.js`:
    `isProductType`, `isItemDetail`, `isItemListCard`, `isOptionAxis`, `isOptionVariant`, `isDimensions`, `isPriceTiers`, `isQuantity`,
    `isSellerCard`, the matching `check*` functions that list the problems, and `checkItemAgainstProductType`) and 14 fixtures
    (`fixtures/`, built lazily through `getFixtures()` / `getFixture(id)`). All exported from `@epicmkt/shared`; nothing is built at import time.
  - `ItemDetail` gains four fields: `productType` (id or `null`), `priceTiers` (list or `null`), `quantity` (`{min, step, unit}` or `null`),
    `dimensions` (or `null`). Option variants may carry `dimensions`, `weightGrams` and `priceTiers`; an option axis may carry `dependsOn`.
    Everything else keeps today's shape (`options`, `optionVariants`, `optionAvailability`, `sizeChart`).
  - No new `priceType`. Per kg is `{ priceType: "fixed" | "from", unit: "kg", quantity }`; tiers are `{ priceType: "from", priceTiers }`.
  - Mock API (`backend/src`): `getItemDetail` serves the 14 fixtures by id (`fx-*`); new `getItemList({ productType, businessId, limit, offset })`
    -> `{ items, total }`; new `getRelatedItems(itemId, opts)` (same product group for a fixture, the existing similar-items ranking
    for any other item); new `getSellerProductTypes()` (the mock of `seller_product_types`).
  - Fixture ids: `fx-phone`, `fx-sandisk`, `fx-shoes`, `fx-table`, `fx-sofa`, `fx-bread`, `fx-water`, `fx-led-strip`, `fx-led-bulb`,
    `fx-printing`, `fx-butcher`, `fx-necklace`, `fx-fragrance`, `fx-legacy`, all under the store `fixture-store` (`fx-store`).
  - Root `package.json`: `test:shared`, `test:db`, `test:fn`, `test:fn:db` and `admin/package.json` `test` use globs.
- Why: Lanes B and C build against these types and fixtures with no database; nobody edits a test list again.
- Assumptions made where the brief left room (change them with a new entry, not by editing this one):
  - The phone's price follows the colour only (Black 25,000, Grey 24,000); the three storages (64, 128, 256 GB) do not change the price.
  - `ItemListCard.business` is the full `SellerCard`, as `getSimilarItems` returns, not the lean block `getAllProducts` returns. For that
    reason `getItemList` serves fixtures only; the real mock products stay on `getAllProducts` until the live list returns the same cards.
  - `getRelated` means "same product group, another item" for typed items.
- Who must act:
  - Client lane: expose `items.getList` and `items.getRelated` (request below).
  - Seller lane: expose the `seller_product_types` mock (request below).
  - Lane A (migrations): the live `items_detail`, list and `seller_product_types` must return these shapes. Not started.
- Request files: `docs/requests/2026-11-05-w0-to-client-items-list-and-related.md`, `docs/requests/2026-11-05-w0-to-seller-product-types.md`

## 2026-11-05 · A03 · Remaining measure scales

- What: 26 scales added under `shared/src/scales/remaining/` (new files only): `length`, `dimensions`, `bed-size`, `thickness`, `diameter`,
  `gauge`, `cross-section`, `tyre-size`, `paper-size`, `print-size`, `count`, `volume`, `weight`, `duration`, `portion`, `vehicle-class`,
  `compat-model`, `voltage`, `power`, `current`, `battery-capacity`, `color-temperature`, `ip-rating`, `gsm`, `frame-size`, `label`.
  Each is `{id, parse(raw, ctx), format(value, opts), sizeKey(value), compare(a, b), toBase(value), plausible(typeId, axisKey, value)}`;
  `registerRemainingScales(register)` and `REMAINING_SCALES` hand them to A02's registry. Rules and examples: `docs/contracts/scales.md`.
- Shape: the stored value stays `{scale, system?, value, unit?, width?, shape?}`; nothing was added to it. `sizeKey` is
  `scale:system:value[:unit]` with `-` for an absent system, so the scale id (always first) keeps scales from colliding.
- `plausible` answers `{ok:true}`, `{ok:true, warn}` or `{ok:false, warn}` (the `warn` text says why a value cannot be right).
- Assumptions made where the brief left room (change them with a new entry, not by editing this one):
  - `dimensions` stores the shape in both `shape` and `system`; `toBase` is an array of millimetres (one per part). `cross-section`
    does the same for `rect` and `area`.
  - A month counts as 30 days and a year as 365 days in `duration.toBase`; used only for ordering.
  - `bed-size`, `cross-section` (rect), `print-size` write the smaller side first, so `6x4` is stored as `4x6`.
  - `gauge` takes SWG numbers 8 to 36 or a thickness in mm; `paper-size` is a fixed list (A0 to A7, B4 to B6, C3 to C6, DL, Letter, Legal);
    `print-size` also reads the lab names 4R, 5R, 6R, 8R, 10R, 12R.
  - Units are stored lower case (`l`, `kw`, `mah`); `format` shows the proper label (`L`, `kW`, `mAh`).
- Who must act:
  - Lane A (A02): call `registerRemainingScales` (or spread `REMAINING_SCALES`) from `shared/src/scales/index.js`; swap `slugKey` for
    `normalizeValueKey` if you want one key function (`// TODO(contract:A02)` marks the spots). Add the files to `scripts/sync-shared.mjs`
    when the edge functions need them. Request: `docs/requests/2026-11-05-a03-to-a02-register-remaining-scales.md`.
## 2026-11-05 A02: Scale framework (Wave 1)

- Contract: v1 (additive; nothing existing changes)
- Lane / author: Lane A, prompt A02 (scales)
- What changed:
  - New `shared/src/scales/` with the registry API from Contract v1: `parse(scaleId, raw, ctx)`, `format`, `sizeKey`, `compare`, `toBase`,
    `plausible(typeId, axisKey, value)`, `validateAxisValues(axisDef, values, ctx?)`, plus `defineScale` / `registerScale` for plug-in scales.
  - Scales: `apparel-alpha`, `apparel-numeric`, `kids-age`, `collar-inch`, `shoe`, `screen-inch`, `storage`, `body-measure`, `ring-size`. Shoe conversion data is a plain
    table, `SHOE_CHART`. A02 had also written `volume` and `weight`; A03 merged first with its own, so A02 dropped its versions.
  - Registers the 26 A03 scales (`shared/src/scales/remaining/`) through `adoptScale()`; the registry holds 35 scales.
  - Exported from `@epicmkt/shared` as `scales` (namespace, because `parse`, `format` and `compare` are too generic for the package root) and flat:
    `sizeKey`, `validateAxisValues`, `registerScale`, `defineScale`, `listScales`. Table: `docs/contracts/scales.md`.
- Why: Wave 2 onward stores option values as `{scale, system?, value, unit?, width?}` and needs one place to parse, order and de-duplicate sizes.
- Assumptions made where the brief left room (change them with a new entry, not by editing this one):
  - Parse errors are `{ code, message, needs?, options? }`; the brief only says `{ ok: false, error }`. A03's string errors are converted by `adoptScale()`.
  - `validateAxisValues` also merges same-size values typed in different units (1000 g = 1 kg) when the scale gives a numeric base.
  - `sizeKey` uses `-` when a scale has no system (the A03 convention); `width` is not part of the key.
  - `validateAxisValues` returns `{ ok, values, errors, warnings }`, merges duplicates, and orders values by `compare`.
  - `plausible` returns `ok: false` for a wrong scale or a value outside the hard limits, `ok: true` with `warn` for unusual values.
  - Contract v1 as shipped in `docs/contracts/v1.md` does not yet have `AxisDef.scale` or stored scale values; `validateAxisValues` reads only
    `axisDef.scale` and `axisDef.key`. Stand-in marker: `TODO(contract:A01)` where the type and axis shapes are assumed (see `plausibility.js`).
- Who must act:
  - Lane A (next prompts): give product types `AxisDef` axes with `scale`, and persist stored values; A05 admin editor for `SHOE_CHART`.
  - Whoever owns `scripts/sync-shared.mjs`: add `scales/*` and `scales/remaining/*` to the synced file list if the edge functions need them (request below).
  - A03: read `docs/requests/2026-11-05-a02-to-a03-registered-and-differences.md` (what was registered, and three things A03 may want to change).
- Request files: `docs/requests/2026-11-05-a02-to-supabase-sync-scales-to-edge-functions.md`, `docs/requests/2026-11-05-a02-to-a03-registered-and-differences.md`

## 2026-11-06 A18: Open values dictionary (typed material, colour, brand, finish, flavour)

- Contract: v1 (additive; nothing existing changes)
- Lane / author: Lane A, open values dictionary prompt (database)
- What changed:
  - Migration `0090_option_values.sql`: tables `option_values` and `item_option_value_uses`; `normalize_value_key(text)`; the contract's
    `seller_option_values(kind, query, limit)`; `seller_add_option_value(kind, label, hex)`; `seller_link_item_values(item, uses)`;
    `public_option_value_filter(kind)`; `admin_option_values`, `admin_approve_option_value`, `admin_update_option_value`,
    `admin_rename_option_value`, `admin_merge_option_value`. `seller_save_item` is not touched.
  - `shared/src/openValues.js`, exported from `@epicmkt/shared`: `normalizeValueKey` (the one canonical key function the contract lists),
    `cleanValueLabel`, `validateOpenValue`, `matchRank`, `matchOpenValues`, `isHexColor`, `VALUE_KINDS`, `VALUE_STATUSES`, `KEY_CASES`.
  - Shapes: a value is `{id, kind, label, key, status: pending|approved|merged, hex, tags[]}`. `seller_option_values` returns
    `{kind, query, matches: [value + uses], canAdd, addLabel}`; `seller_add_option_value` returns `{created, value}`; rename and merge return the value plus
    `itemsUpdated`. Errors are `P0001` messages: `invalid_kind`, `invalid_label`, `label_too_long`, `invalid_hex`, `too_many_pending` (50 per shop),
    `value_exists`, `value_merged`, `same_value`, `kind_mismatch`, `value_not_found`, `item_not_found`, `invalid_uses`.
- Why: a seller can type a material, colour or brand that is not listed; it is usable at once, shown as typed and queued for review; admin approves,
  renames or merges it and every item using it follows. "Samsung", "SAMSUNG" and "samsung" are one value, so one filter choice.
- Assumptions made where the brief left room (change them with a new entry, not by editing this one):
  - Key rules: NFKD, accents dropped, NFC, lower case, apostrophes dropped, "&" read as "and", runs of spaces and punctuation become one space.
    Written in `openValues.js`; the db test runs one table (`KEY_CASES`) through both functions.
  - Items refer to a value through `item_option_value_uses(item_id, slot, value_id)`, slot `brand` (items.brand), `spec` (a spec row's value, also the
    per-variant rows) or `axis` (an option value's label; its id and so every variant combination stays). The app calls `seller_link_item_values` after
    `seller_save_item`. Rename and merge rewrite the item text found by key, only for linked items. Items with no links are untouched.
    TODO(contract:A01): when product types give typed spec rows and option values a `valueId`, point the rewrite at those.
  - A merged value keeps its key, so the old spelling resolves to the target; a merge never leaves a chain. Merging copies tags and fills a missing shade.
  - Rename is refused when another live value of the kind has that key (`value_exists`): merge instead. Rename keeps the status.
  - The admin functions need the `reviewer` role (owner always passes). There is no undo for a value merge.
  - A new value is always `pending`; there is no auto-approve.
- Who must act:
  - Seller lane: call `seller_option_values` for the type-ahead and `seller_add_option_value` for Add "<typed>"; call `seller_link_item_values` after a save.
  - Admin lane: a review page over `admin_option_values` and the three actions (`admin_*` names above).
  - Client lane: filter lists from `public_option_value_filter`.
  - Whoever owns `scripts/sync-shared.mjs`: add `openValues.js` if an edge function needs it (request below). No edge function uses it today.
- Request files: `docs/requests/2026-11-06-a18-to-supabase-sync-open-values.md`

## 2026-11-06 A08: Departments, selling restrictions and missing-type requests (Wave 1)

- Contract: v1 (additive; nothing existing changes)
- Lane / author: Lane A, prompt A08
- What changed:
  - Migration `0091_departments_restrictions.sql` (first written as 0089; renumbered twice, after `0089_break_exceptions.sql` and `0090_option_values.sql` reached main): tables `departments`, `product_types` (contract-shaped: `id, slug, name, kind, department_id, category_ids,
    restricted_to, quantity_mode, axes, spec_rows, size_chart_id, active`), `type_requests`; column `items.product_type_id` (null = Other goods).
  - **`restrictedTo[]` is a list of shop category ids** (`businesses.category_id`, the ids in `client/src/data/categories.js`). Empty or absent = any shop.
    Regulated: `prescription-medicine` -> `chemist`; `vet-medicine`, `agrochemicals` -> `agrovet`. Written in code in `shared/src/types/restrictions.js`
    (`REGULATED_TYPES`, `canSellType`, `sellableTypesFor`, `cleanTypeRequest`, `TYPE_ERRORS`) and a DB test keeps the seed equal to it.
    An unknown category in a restriction fails closed (nobody can sell the type).
  - `seller_save_item(uuid, jsonb)` accepts `productTypeId`: key absent = leave the type alone; `null` = Other goods; text = a type the shop may sell.
    Errors: `type_not_allowed`, `unknown_product_type`, `invalid_product_type`. It is now a thin wrapper over the 0086 function, renamed
    `seller_save_item_base` (no browser grant). A trigger on `items` enforces the same rule for every writer. `seller_check_item` reports the same code as
    `{ok:false, issues:[{code}]}`.
  - `seller_request_type(name, note)` -> request id. Name 2-80 chars, note up to 500, one open request per shop per name (asking again returns the open one),
    at most 20 open per shop (`too_many_type_requests`). A seller may `select` their own rows from `type_requests`.
  - `admin_type_requests_list(status default 'pending')` (`pending | resolved | declined | all`) -> rows `{id, name, note, status, created_at, resolved_at,
    resolvedTypeId, adminNote, businessId, businessName, sellerId, categoryId, alsoAskedBy}`.
    `admin_resolve_type_request(id, outcome 'resolved'|'declined', type_id?, note?)`: owner or reviewer; declining needs a note; a closed request
    cannot be resolved again (`type_request_closed`). Audited as `type_request.resolved` / `type_request.declined`.
  - `seller_product_types()` -> `{ departments: [{id, name}], types: [ProductType] }`, leaving out types this shop may not sell. `restrictedTo` and
    `sizeChartId` appear on a type only when set.
- Why: sellers need departments and a type picker that never offers regulated goods to the wrong shop; a missing type must not block adding an item.
- Assumptions made where the brief left room (change them with a new entry, not by editing this one):
  - A06 is not merged, so `product_types` is created here, seeded with only five types (the regulated three, `fragrance`, `stationery`).
    `// TODO(contract:A06)` marks the seed, the `seller_product_types` body and `REGULATED_TYPES`. A06 must add its types with
    `insert ... on conflict (id) do update` and add columns with `add column if not exists`; `fragrance` keeps the W0 id.
  - Departments: the 13 named ones plus one per live category group (water-energy, food-drink, medicine-health, ...), not one per live category.
  - A type's restriction is checked when the type is set or changed, not on every edit, so an item stays editable if the shop later changes category.
  - Admin list/resolve are SQL RPCs called straight from the admin app (as the other `admin_*` are), so `supabase/functions/**` is unchanged.
- Who must act:
  - Seller lane: wrappers for `seller_product_types` and `seller_request_type`; send `productTypeId` from the editor (request below).
  - Admin lane: a type-requests page on the two admin RPCs (request below).
  - Lane A (A06): merge with the tables above; see the assumptions.
- Request files: `docs/requests/2026-11-06-a08-to-seller-type-picker-api.md`, `docs/requests/2026-11-06-a08-to-admin-type-requests-page.md`

## 2026-11-06 A18b: Open values screens and wiring (seller, admin, buyer)

- Contract: v1 (additive; nothing existing changes)
- Lane / author: Lane A, at the owner's request, because A18 left these three screens undone. They touch the seller, admin and client apps, so the other lanes should review them.
- What changed:
  - Migration `0092_products_snapshot_brand.sql`: `products_snapshot` also returns each item's `brand` (one extra column; signature and paging unchanged).
  - Seller: `findOptionValues`, `addOptionValue`, `linkItemValues` in the seller API (live, mock, contract list); a `ValueField` type-ahead (ARIA combobox) used for Brand in the item editor;
    on save the editor settles the brand against the dictionary (typed "SAMSUNG" saves as the existing "Samsung") and calls `seller_link_item_values`. A dictionary failure never blocks a save.
  - Admin: page `/admin/open-values` (nav item under Catalogue): waiting / approved / merged / all, kind filter, search, approve, rename, merge (with an "N items will become X" warning), tags and shade.
    New permissions `values.view` and `values.review` (reviewer; owner implied), matching `has_role(array['reviewer'])`.
  - Buyer: a Brand filter on the home products (`pbrand` in the address, one choice per brand key, named by the most used spelling, live counts, removable chip). Grouping is done with `normalizeValueKey`.
- Assumptions (change with a new entry, not by editing this one):
  - The editor owns only the `brand` slot of `seller_link_item_values`. The call replaces ALL of an item's links, so when spec or option values become dictionary values (TODO(contract:A01)) the editor must send every slot it owns.
  - The buyer filter groups on the brand text in the snapshot, not on the link table, so it also works for items saved before the dictionary existed.
  - `public_option_value_filter` (0090) is not used by the client yet; the snapshot route needs no extra request. It stays available for a standalone brand list.
  - Only Brand is typed-ahead in the seller editor today; material, colour, finish and flavour fields come with product types (A01).

## 2026-11-06 - A05: size charts by product type, and the shoe conversion chart (Lane A)

- Migration `0093_size_chart_types_shoe_conversion.sql`. Nothing from A04 (`0086`) or A08 (`0091`) is removed or renamed.
  - The link between a type and its chart is the contract's `ProductType.sizeChartId`, stored in `product_types.size_chart_id` (A08 added the column and
    `seller_product_types` already returns it). A05 adds the foreign key (`on delete restrict`). A type has ONE default chart; an item can still pick any chart
    (`items.size_chart_id`) and override its rows (`items.size_chart_override`).
  - `public_size_charts` and `admin_size_charts_list` gain `product_type_ids`, worked out from that column (appended; existing readers are unaffected).
  - `admin_save_size_chart` accepts `product_type_ids`: it points those types at the chart (a type moves from its old chart) and releases the types left out.
    An absent key changes nothing; null or `[]` releases all. Error `invalid_type_ids` (a type that does not exist, a repeat, a non-list, more than 20).
  - `admin_delete_size_chart` also refuses a chart that a type uses (`size_chart_in_use`).
  - `size_charts_for_type(p_type, p_category default null)`: public. The type's chart; if the type has none, the category's charts that no type uses.
  - `attach_default_size_charts()` (service role, safe to repeat) points the types `dress` and `shirt` at the seeded charts when they have none.
  - `shoe_conversion` (one row) holds `{adult: [...], kids: [...]}` in the shape of `shared/src/scales/shoeChart.js`, plus `version`. `public_shoe_conversion`
    is the public read. `admin_save_shoe_conversion(chart) -> version` is owner only, validated by `shoe_chart_valid`, audited.
  - Seeds: Dresses and tops (cm), Shirt collar, Men's shoes, Women's shoes, Kids clothes (age), and the default shoe conversion chart.
- `shared/src/sizeCharts.js`: `convertShoe(value, toSystem, chart?)`, `cleanShoeConversion`, `shoeChartFrom`, `shoeChartRows`, `shoeTable`,
  `pickSizeChart({item, type, charts})`, `SEED_SIZE_CHARTS`. Exported from the shared barrel. Errors from `convertShoe` use A02's `{code, message}` shape
  (`unknown-system`, `out-of-range`, `no-equivalent`, plus the shoe scale's own codes for text input).
- Backend mock: `getSizeChartsForType`, `getShoeConversion`, `saveShoeConversion`. `listSizeCharts` keeps its six keys (the seller app and its test read them).
- Assumptions (change with a new entry, not by editing this one):
  - The men's and women's shoe tables are size charts built from the one conversion chart (which stores both US columns in each row, as A02's `SHOE_CHART` does).
    Because a type has one chart, neither is a type's default; a seller picks one per item.
  - `dress` and `shirt` are guesses at A06's type ids. A06 should call `select attach_default_size_charts()` after it seeds its types (or set `size_chart_id` itself).
  - Charts are chosen for a buyer in this order: the item's own `size_chart_id` (with its override), then the type's chart, then the category's chart that no type
    uses (`pickSizeChart`). A06 applies it in `items.getDetail`.
- Who must act:
  - Admin lane: pages for charts and the shoe chart (`docs/requests/2026-11-06-a05-to-admin-size-chart-and-shoe-conversion-pages.md`).
  - Lane A (A06): `admin_save_product_type` should keep `size_chart_id` (or leave it alone); call `pickSizeChart` in `items.getDetail`; use `convertShoe` to show a size in the buyer's system.
  - Edge functions: `shared/src/sizeCharts.js` is not synced; add the `sizeCharts.js` and `seller/options.js` entries to `scripts/sync-shared.mjs` when a function needs them.

## 2026-11-08 — Admin: Size charts and shoe conversion pages (prompt 1.9)

- New admin page `Catalogue → Size charts` (`/admin/size-charts`). Tabs: **Charts** (list, search, create, edit, duplicate, delete) and **Shoe conversion** (Adult and Kids tables, reset to default, preview by audience, "try a size").
- Permissions: `sizecharts.view` (reviewer, support) and `sizecharts.edit` (owner only, matching the database).
- `shared/src/chartUnits.js` (`convertCell`, `measurementColumns`, `chartInUnit`, `canToggleUnit`, `matchRow`) now lives in shared and is exported from the barrel. The client keeps its copy in `client/src/lib/chartUnits.js` until it re-exports from shared.
- Admin API: `listSizeCharts`, `listProductTypes`, `saveSizeChart`, `deleteSizeChart`, `getShoeConversion`, `saveShoeConversion` (mock and live; live uses the 0093 RPCs).
- `useTableLabels` skips tables inside `[data-no-cards]`, so a grid or chart preview stays a real table on a phone.
- Left undone: assigning a chart to one item from admin (no admin RPC exists; sellers choose per item).

## 2026-11-12 — Admin: a size chart for one single item (migration 0100)

- `admin_set_item_size_chart(item, chart)` (owner only; chart null clears; the chart must exist and be active; a different chart drops the item's own row edits; audited as `item.size_chart`; setting the same chart again changes and audits nothing).
- `admin_items_for_size_chart(chart, query, limit)` (owner, reviewer, support): the items on a chart, or items matching a name search (a `%` or `_` in the search is plain text).
- Admin: the chart editor has an "Items on this chart" section (look, search by name, put an item on the chart, take it off). Admin API: `listItemsForSizeChart`, `setItemSizeChart` (mock and live).
- Sellers still choose a chart on their own items through `seller_save_item`; this is for fixing a wrong chart without the seller.
## 2026-11-07 - Sizes 1.6 and 1.7: size chart modal, scale-aware option labels (buyer)

- Two OPTIONAL, additive fields on option data. Nothing is removed or renamed; an item without them reads exactly as before.
  - `axis.scale`: a scale id (`shoe`, `collar-inch`, `storage` ...). The buyer page parses each value's label with it.
  - `value.stored`: a stored scale value `{scale, system?, value, unit?}` for one option value. It wins over `axis.scale`.
- Assumptions (change with a new entry, not by editing this one):
  - With neither field, the scale comes from `client/src/lib/scaleLabels.js` `AXIS_SCALES`: product type id + axis key (`shoes-eu.size` -> shoe, `sofa.seats` -> count,
    `phone.storage` -> storage, `led-strip.length` -> length ...). An item with no product type is never rewritten.
  - A label that does not parse stays exactly as the seller wrote it. The option value id is never changed, so a buyer's choice and the `?v=` link survive a system switch.
  - The shoe system (EU, UK, US men, US women, cm) is the buyer's, remembered in `localStorage` (`epicmkt-shoe-system`); else the system the item's first shoe value is written in; else EU. No shop sets it.
  - A variant's `dimensions` `{length, width, height, unit}` is shown as "Size: 160 × 88 × 85 cm" for the selected option.
  - The size chart link sits in the header line of the first size-like axis (key or label matches size, collar, shoe, waist, fit), else the first axis. It is hidden when `item.sizeChart` is null.
  - `ui` `Modal` gains `variant="sheet"`, a page scroll lock and focus return to the opener. Existing callers are unchanged (the defaults keep a centred card; scroll lock and focus return are on by default and harmless there).
  - The collar scale formats as `16"`; the item page shows `16 in` as the prompt asks.
## 2026-11-12 — Seller: scale value editors (prompts 1.4 and 1.5)

- `seller/src/components/values/scale/`: `ScaleValuesEditor` (any registered scale) and named wrappers for choice (`label` scale), count, volume, weight, duration, portion, voltage, power, ip-rating, colour temperature (1.4) and apparel alpha/numeric, kids age, collar, shoe, screen, storage, length, bed size, tyre, paper (1.5). `valuesEditorFor(scaleId)` picks one.
- `DimensionsEditor` / `DimensionForm` / `OptionDimensionsEditor`: labels from the type (table L x W x H, sofa W x D x H, door W x H, round table Diameter x Height), unit cm/m/in/ft, plausibility warns and never blocks, one size per option for sofas.
- `scales` now also exports `dimensionLabels`, `dimensionProfileId`, `DIMENSION_PROFILES` (additive; edge copy synced).
- Values are always stored scale values; same size twice merges by sizeKey (and by base amount) with a quiet status message.
## B07: Options step and dependent options editor (Prompts 3.2, 3.3)

- New `shared/src/options/editor.js`, exported from `@epicmkt/shared`: `emptyOptionsForm`, axis/value/row operations, `dependentSets` and friends, `summarize`/`summaryText`, `checkOptions`, `optionsFromServer`, `optionsPayload`, `effectiveLimits`/`limitMessage`. No contract shape changed: the save still sends `options: { axes, variants, defaultChoice }` as in migration 0086.
- Seller editor: the Options step is live (`steps/OptionsStep.jsx`, `steps/options/*`): axes, combinations, dependent lists, "Fill prices faster" (same price, by one option, base + difference) and plain price-typo warnings. Prices are always stored per combination.
- Type axes: a product type's `axes` (`{ key, label, display, scale? }`) give a one-tap "Use the usual options" start; values on a scale axis go through `scales.parse/format`. Seller fixtures (`AddItem.fixtures.js`) now carry axes for Dress, Shoes, Perfume and Phone. `TODO(contract:A06)` until the real `seller_product_types` returns them.
- Plan caps: the subscription's `limits[planKey].options` (`{ axes, values, variants }`) can lower the hard limits (3 / 40 / 200); the mock sends them for both plans. Missing means the hard limits.
- Custom size (Prompts 3.4 and 3.7): `shared/src/options/customSize.js`, `client/src/components/item/CustomSize.jsx`, `steps/options/CustomSizeEditor.jsx`, all tested but OFF (`CUSTOM_SIZE_STORED = false`) until the data layer stores `customSize`: see `docs/requests/2026-11-07-b07-to-data-custom-size-storage.md`.

## 2026-11-07 A-tiers: Quantity tier pricing (tiers.js, migration 0094, seller_save_item, priceFor)

- Contract: v1 (additive; nothing existing changes)
- Lane / author: Lane A, quantity tier pricing prompt
- What changed:
  - `shared/src/pricing/tiers.js`, exported from `@epicmkt/shared`: `validateTiers(tiers, mode)`, `priceTiered({tiers, mode, qty, adjust})`, `nextTierHint`, `tierIndex`, `kesText`, `TIER_MODES`, `TIER_LIMITS`.
  - Tiers keep the contract shape `{minQty, maxQty, unitPrice}`; the mode is stored beside them: `whole` (the tier price applies to every unit) or `graduated` (each band at its own price).
  - `priceFor` (shared/src/pricing.js, from the pricing core) now uses `tiers.js`: it reads `priceTierMode` (variant, else item, default `whole`), prices graduated bands (each band after the sale or flash price), and returns two new fields: `next` (`{from, more, unit, text}`, e.g. "Add 3 more for KES 7 each", or null) and `bands` (graduated only, else null). In graduated mode `unit` is the average per unit and `total` is exact; an offer is checked against that average. Invalid tiers fall back to the regular price. Existing results are unchanged for items without tiers or with whole tiers.
  - Migration `0094_price_tiers.sql`: `items.price_tiers`, `items.price_tier_mode` (default `whole`), `item_variants.price_tiers`; `price_tiers_valid(jsonb)`; `seller_save_item` is wrapped again (the 0091 text is now `seller_save_item_typed`, no browser grant).
  - `seller_save_item` accepts `priceTiers` (list or null), `priceTierMode`, and `options.variants[].priceTiers`. Key absent = leave alone; null = clear. Errors: `invalid_price_tiers`, `tiers_need_from_price`, `item_in_flash_sale`.
- Assumptions made where the brief left room (change them with a new entry, not by editing this one):
  - Tier prices are whole amounts of 1 or more, like the rest of the pricing core (integer shillings); at most 10 tiers; quantities up to 1,000,000; no extra keys on a tier; `maxQty` must be present (null on the last tier).
  - The mode belongs to the item; a variant's own tiers use the item's mode unless the variant sets `priceTierMode`.
  - An item with tiers (or with tiers on any combination) must be priced `from`, as the contract validator already says for items.
  - Tiers cannot change while the item is in a scheduled or live flash sale (same rule as price).
  - Flash with tiers: the sale price or flash price is applied to each tier's price (the lower of the two, as for any listed price); a flash sale price never raises a tier price.
  - There is no save edge function; the save is SQL, so `supabase/functions/**` is unchanged. SQL and JS validation are kept equal by `supabase/tests/price-tiers.test.mjs`.
  - Graduated tiers apply to whole quantities; a measured (fractional) quantity is priced as `whole`.
- Who must act:
  - Seller lane: send `priceTiers` and `priceTierMode` from the editor.
  - Whoever builds `items.getDetail`: return `priceTiers`, `priceTierMode` and each variant's `priceTiers`.
  - `seller_duplicate_item` does not copy tiers yet; `seller_check_item` does not report tier issues yet.
- Request files: none

## 2026-11-07 A-flash-combo: Flash sale per combination (migration 0095, validateFlashVariants)

- Contract: v1 (additive; nothing existing changes)
- Lane / author: Lane A, flash sale per combination prompt
- What changed:
  - Migration `0095_flash_per_combination.sql`: `flash_sales.variant_target` (`all` default | `chosen`); `variant_overrides` (0013) now carries `{combo, type, value}` entries, `type` being `percent | amount_off | sale_price`, `combo` the `item_variants.combo_key` (`colour=black|storage=64`). Older `{variantId, salePrice}` entries stay valid and are ignored.
  - A trigger `t_flash_sales_variants` (the 0013 trigger is untouched) refuses bad overrides. Errors (P0001): `invalid_flash_overrides`, `flash_needs_combinations`, `invalid_flash_target`, `discount_too_large`, `sale_price_not_lower`. Changing `variant_target` after the sale starts is `flash_locked`, like the other flash fields.
  - `public_flash_sales` gains two last columns: `variant_target` and `variant_flash` (`[{combo, choice, regularPrice, salePrice}]`, only combinations on sale, or null). `sale_price` for a sale with `chosen` or with overrides is the lowest price a buyer can pay across the sold combinations; a sale with neither is priced exactly as before.
  - `public_item_options(item)` (renamed inner `public_item_options_base`) adds `flash` to every `optionVariants[]` entry while the item has a live sale: `{type, value, regularPrice, salePrice, endsAt}` or `null`. With no live sale the payload is unchanged.
  - `shared/src/flash/validateFlashVariants.js`, exported from `@epicmkt/shared`: `validateFlashVariants(flash, item)` -> `{ok, errors:[{code, combo?}], targets:[{combo, regularPrice, salePrice}]}`, `flashComboPrice`, `overridesShapeValid`, `FLASH_TARGETS`, `FLASH_OVERRIDE_LIMIT`. Input `flash` is `{discountType, discountValue, variantTarget, variantOverrides}`.
- Assumptions made where the brief left room (change them with a new entry, not by editing this one):
  - A sold combination is a stored `item_variants` row with its own price whose status is not `unavailable` (the pricing core's `isSold`). Out of stock combinations can still be put on sale. A combination with no price of its own is not sold and cannot be targeted.
  - A combination's regular price is its own price. Variant `sale_price` is ignored.
  - With `all`, a discount that cannot lower a combination (amount off above its price, sale price above it) skips that combination instead of refusing the sale; an explicit override that cannot lower its combination is refused.
  - With `chosen` the sale's own `discount_type` and `discount_value` are still required and are checked against the item price by the 0013 rules, but are not applied to combinations that are not listed.
  - The database function cannot call the JS file, so the same rules are written in SQL and `supabase/tests/flash-per-combination.test.mjs` runs one table of cases through both.
  - `priceFor` reads the new shape: `shared/src/pricing/deals.js` gains `flashTarget(sale, item, variant)`, which resolves `sale.variantTarget` and `sale.variantOverrides` entries `{combo, type, value}` through `comboKey` (this settles `TODO(contract:A01)`); older id entries behave as before. A tier price takes the combination's flash per unit.
- Who must act:
  - Seller lane: the flash form can send `variant_target` and `variant_overrides` in the existing insert.
  - Client lane: show `optionVariants[].flash` and `variant_flash`.
  - Whoever maps the public flash sale into `item.flash`: pass `variantTarget` (from `variant_target`) and `variantOverrides` (from `variant_overrides`) as they are; `priceFor` does the rest.
  - Whoever builds `items.getDetail`: carry the per-variant `flash` where the buyer page wants it.
- Request files: none

## 2026-11-07 A-price-range: Denormalised price range and list payloads (migration 0096, mock getItemList)

- Contract: v1 (additive; nothing existing changes)
- Lane / author: Lane A, denormalised price range prompt
- What changed:
  - Migration `0096_price_range_columns.sql` adds to `items`: `price_min`, `price_high`, `has_options`, `department_id`, `has_3d`. `product_type_id` already existed (0091). The brief's `price_max` is NOT a new column: `items.price_max` already holds the seller's "range" top, so the highest price a buyer can pay is stored as `price_high` and is called `priceMax` in payloads.
  - `price_min` / `price_high` are the lowest and highest price one unit costs a buyer now, following the pricing core's `priceBounds`: over sold combinations (own price, status not `unavailable`), in-stock ones first (all of them when none is in stock). Per combination: its sale price, the first quantity tier's price (quantity 1), and a live flash sale on that combination. Whole KES. Offers are not included. A `range` item keeps its seller range (`price_max` as the top); price types other than fixed, from and range, and items with no price, have null. Legacy id-shaped flash overrides count as 'all' in the database.
  - Backfill: every existing item is computed once; an item with no options, tiers or flash gets `price_min = price_high = price` (a `range` item gets `price_max` as its top).
  - Kept by triggers on `items` (every insert and update; a direct write to these columns is overwritten), `item_variants`, `flash_sales` and `product_types`, so `seller_save_item`, bulk edits, the flash sweep and admin changes are all covered. A flash that starts or ends by the clock shows when the sweep next runs (within a minute).
  - `public_items` gains the last columns `price_min, price_high, has_options, department_id, product_type_id, has_3d`.
  - `products_snapshot` items gain `price_min, price_max (= price_high), has_price_range, has_options, department_id, product_type_id, has_3d`. `search_businesses` and `search_facets` use `min(price_min)` for `from_price`, so the price filter and the price sorts use what a buyer can actually pay.
  - Mock: `getItemList` and `getRelatedItems` cards carry `priceMin, priceMax, hasPriceRange, hasOptions, departmentId, productTypeId, has3d`; `getItemList` takes `minPrice`, `maxPrice` and `sort` (`price_asc` | `price_desc`) on `priceMin`.
- Assumptions made where the brief left room (change them with a new entry, not by editing this one):
  - `has_options` is true when the item has option axes or the older variants list. `department_id` is the product type's department, null when there is no type.
  - `has_3d` stays false: nothing in the repo stores a 3D view yet (`view3d` is only named in the contract). Whoever adds it sets the column in the same change.
  - `hasPriceRange` is `priceMin < priceMax`, worked out where the payload is built (the snapshot returns it as `has_price_range`).
  - Fixture product types carry no `departmentId`, so the mock's `departmentId` is null (`TODO(contract:A-dept)`).
  - The existing test `listings.test.mjs` pins the column list of `public_items`; its expected tail now includes the six new columns.
- Who must act:
  - Client lane: read `price_min`, `price_max`, `has_price_range`, `has_options`, `department_id`, `product_type_id`, `has_3d` from the snapshot; show "From" when `has_price_range`.
  - Whoever builds `items.getList` for real: return the camelCase names above from `public_items`.
- Request files: none

## 2026-11-11 A-tiers-followup: duplicate keeps tiers (migration 0097)

- Contract: v1 (additive)
- What changed: `seller_duplicate_item` now also copies `price_tiers` and `price_tier_mode` of the item and `price_tiers` of each combination (the previous function is kept as `seller_duplicate_item_base`, service_role only). `seller_check_item` already reported `invalid_price_tiers`, `tiers_need_from_price` and `item_in_flash_sale` because it runs the real save; tests now pin that.

## 2026-11-12 A-range-followup: legacy flash targets in the price range (migration 0098)

- Contract: v1 (additive)
- What changed: a flash sale saved with the older id entries (`{ variantId }`) now applies only to the listed combinations in `price_min`/`price_high` and in the `flash` of `public_item_options`, as `priceFor` does (new `flash_variant_price`). Items are recomputed once.
- Decision: offers stay out of the stored range. They depend on the shop's time of day and weekday and mostly change the total for a quantity, so they are not a stable "from" price; they are shown as offer badges. The mock list range ignores offers to match.
- Not changed: `public_flash_sales.variant_flash` still treats id entries as "all" (its rows carry no variant id yet); `has_3d` stays false and `test:fn` needs Deno.

## 2026-11-12 5.2: Specification rules engine (specRows on product types)

- Contract: v1 (additive)
- Lane / author: Group 5, Prompt 5.2
- What changed:
  - `ProductType` gains an optional `specRows: SpecRowDef[]` (`{key, label, level, input, choices?, requiredIf?, showIf?}`, at most 4 required). `checkProductType` validates it. Defined for `phone` (warranty required), `bread` (ingredients, allergens) and `drinking-water` (water type).
  - New `shared/src/specRules/`: `specIssues(item, type, { grandfathered })` returns `{blockers, warnings, score}`; `GENERIC_GOODS_TEMPLATE` (nothing required) is used when the type is null or has no `specRows`; `checkSpecRows`. An issue is `{key, label, level, message}`.
  - A row's value is the item's `specs` entry with the same label (case, accents and punctuation ignored); `brand`, `pack-size` and `includes` also read `item.brand`, `item.packSize`, `item.includes`.
  - Fixtures `phone`, `bread`, `drinking-water` now carry the required spec values.
- Not done: `requiredIf` and `showIf` are stored but not evaluated (5.3); server gate (5.4); `specIssues` is not yet in `sync-shared` (5.4 adds it).
- Who must act: nobody.
- Request files: none

## 2026-11-12 5.3: Conditional rules and state label sets

- Contract: v1 (additive)
- Lane / author: Group 5, Prompt 5.3
- What changed:
  - `SpecRowDef.requiredIf` and `showIf` are now evaluated. A condition is `{row, equals | in | tag | present}`, or `{all: [...]}`, `{any: [...]}`, `{not: {...}}`. `requiredIf` true makes the row required; `showIf` false hides the row (no issue, not scored). Rows with `requiredIf` count toward the four-required limit. `checkSpecRows` validates conditions.
  - `tag` conditions read the tags of the row's value from `specIssues(item, type, { tags })`, where `tags` is `{ [normalizeValueKey(value)]: string[] }` or `(value, row) => string[]`. Callers fill it from the open values dictionary.
  - `SpecRowDef.labelSet` (`condition`, `authenticity`, `fragranceState`, `chargerKind`) gives a choice row a fixed list. `LABEL_SETS`, `labelFor`, `rowChoices` in `shared/src/specRules/labels.js`. Authenticity has only original and inspired.
  - A choice row whose value is not in its list is an issue with `code: "invalid"` (blocker when required). Every issue now has `code: "missing" | "invalid"`.
  - A row is also answered by an option axis with the same key (the necklace purity axis).
  - `gold-necklace` gets rows (material required; purity required when the material has the tag `precious-metal`); `fragrance` gets authenticity (required) and fragrance state. Fixtures `necklace` and `fragrance` carry the matching spec values.
- Who must act: whoever calls `specIssues` with real data (5.4) passes `tags` from `option_values`.
- Request files: none

## 2026-11-12 5.4: Publish gate on the server (migration 0100)

- Contract: v1 (additive)
- Lane / author: Group 5, Prompt 5.4
- What changed:
  - `item_check_publish(item jsonb)` returns `{canSave: true, canPublish, grandfathered, blockers[], warnings[], score}`; issues are `{key, label, level, code: "missing"|"invalid", message}`, the same list `specIssues` gives. Input: `{id?, productTypeId, specs:[{label,value}], brand, packSize, includes, axes}`. Prompt 11.1 calls it. `item_spec_issues(item, grandfathered)` is the engine (service_role).
  - SQL twin of `shared/src/specRules` (`spec_*` functions); `supabase/tests/publish-gate.test.mjs` runs both on the fixtures and on edge cases and requires equal answers. Change both together. In the database an empty `product_types.spec_rows` means "no rows defined" and uses the generic goods template.
  - Trigger `items_spec_gate` on `items`: an item cannot become live (`draft = false and visible`), and a live item cannot have its type, specs, options, brand, pack size or includes changed, while a blocker exists. The error is `publish_blocked` (P0001) with the blocker list in `detail`. Drafts and hidden items always save. A tampered client or any other writer is covered because it is a table trigger.
  - Grandfathering: `items.spec_gate_exempt` is true for every item that was not a draft when the migration ran. The first real edit (even while hidden) turns it off for good; until then the item stays live, can be renamed, repriced, hidden and shown, and `item_check_publish` reports its blockers as warnings with `grandfathered: true`.
  - `seller_check_item` is unchanged unless the fields carry `publish`. With `publish` (true or false) the answer adds `spec` (the `item_check_publish` result); with `publish: true`, blockers also make `ok` false and add issues `{code: "spec_missing"|"spec_invalid", key, label, level, message}`. Fields not sent are read from the stored item.
  - `product_types.spec_rows` may hold at most four required rows (a row with `requiredIf` counts); `fragrance` gets its rows. `specRules` and `openValues.js` are now copied to the edge functions by `sync:shared`.
  - Tags for `requiredIf: {tag}` come from `option_values.tags`, following a merged value to its target.
- Not changed: `seller_save_item` (A04 owns it). A new typed item reaches live through `seller_bulk_items('show')`, which now raises `publish_blocked` for the whole call when any item in it is blocked.
- Existing test adjusted: `type-restrictions.test.mjs` retypes a live item to fragrance with a raw update; it now also sets the Authenticity spec the gate requires.
- Who must act: J01 / 11.1 call `item_check_publish`; the seller editor (5.7) sends `publish` to `seller_check_item` and shows `spec` and `issues`; `seller_bulk_items` could skip blocked items instead of failing the call (see request).
- Request files: docs/requests/2026-11-12-g05-to-j01-publish-gate-wiring.md

## 2026-11-12 1.10: sellers write their own size guide (migration 0103)
- Contract: v1 (additive)
- Lane / author: seller + data
- What changed: `items.size_guide` (jsonb `{unit?, columns, rows}`, same shape rules as a size chart); `seller_set_item_size_guide(item, guide)` and `seller_item_size_guide(item)`; `item_size_chart_payload` returns the item's own guide first (`{id: null, own: true}`), else the admin chart as before. Shared: `shared/src/options/sizeGuide.js` (table logic, shoe conversion, checks, payload), `ownSizeChart` and a `guide` input on `publicOptions`. Seller API: `getItemSizeGuide`, `saveItemSizeGuide` (live and mock); `duplicateItem` copies the guide.
- Why: size tables belong to the item and the seller who knows its measurements. Admin charts stay as templates sellers can copy, and as the fallback for items with no guide.
- Who must act: data/admin: run migration 0103 (supabase/catch-up-seller-size-guide.sql for a project that ran the catch-up). Buyer apps need nothing: `item.sizeChart` already carries columns and rows.

## 2026-11-12 G06 A17: 3D data, media roles and signed uploads (migration 0101)

- Contract: v1 (additive; nothing renamed or removed)
- Lane / author: G06 (A17)
- What changed:
  - `item_media` gains `role` (`image | video | spin-frame | model-glb | poster`) and `option_ids text[]` (option VALUE ids, plain ids, no foreign key; J01 adds the link). `kind` gains `model`, `spin`, `poster` (one kind per role), so every existing query that filters `kind = 'image'` or `'video'` is unchanged. Existing rows get `role = kind`. A 3D asset has no option id (the whole item) or exactly one; a photo or video may have several. A photo or video with no option id belongs to the whole item.
  - `public_items.media` now lists photos and videos only and every entry carries `id`, `role`, `optionIds` (only ids of values the item still has). The old keys `path`, `kind`, `duration` and the order are unchanged.
  - `items.has_3d` (column from 0096) is now kept by triggers on `item_media`: true when a visible view exists.
  - New public read `public_item_media3d(item uuid)`: `null` when the item is not public, else `{ view3d, view3dByOption }` made of PATHS: `view3d` = `{ model?: {path, size}, spin?: {frames: [path], count}, poster: path } | null`; `view3dByOption[valueId]` has the same shape for one option value. A view needs a poster AND (a model, or a spin of 12 to 72 frames); anything else is left out. `shared/src/media3d.js` `resolveMedia3d(payload, urlFor)` turns it into the Contract v1 `view3d` shape (`model.url`, `spin.frames` as urls, `poster` url). `view3dByOption` is the one addition to the item detail: the colour a buyer selects uses its own view when it has one, else `view3d`.
  - New API (names in the contract list kept): edge function `seller-media-ticket` is `seller_media_upload_ticket(kind)`; body `{ kind: image|video|model-glb|spin-frame|poster, itemId, type, size, optionIds? }`. Limits: `.glb` 15 MB, pictures 10 MB, video 25 MB, spin 72 frames per scope, 500 3D rows per item. Wrong type 422 `unsupported_type`, too large 413 `too_large`, full 409 `limit_reached`, too many unfinished tickets for one item (160) 429 `too_many_pending`. A model ticket returns `{ path, token, contentType: "model/gltf-binary" }` (upload with that content type); picture tickets return the Cloudinary fields as before. `seller-media3d-finalize` finishes a poster, spin frame or model (the role comes from the ticket; a `.glb` is read back and checked byte by byte; anything refused is deleted). New DB functions: `attach_item_media3d` (service only), `seller_set_media_options(item, media, optionIds)` (photos and videos only), `seller_item_media3d(item)` (the seller's read for B13 and B14), `item_check_media3d(item jsonb)` (issues: `view3d_missing_poster`, `spin_too_few_frames`, `spin_too_many_frames`; for `seller_check_item`, wired by J01).
  - `seller_item_media` lists photos and videos only (plus `role`, `optionIds`); `seller_reorder_item_media` and `seller_reorder_item_photos` ignore 3D rows.
  - Files: the `seller-media` bucket now allows `model/gltf-binary`; `media_register_upload`, the media tables' checks, the garbage-collection trigger and queue, and the orphan sweep know the purposes `item_model`, `item_poster`, `item_spin`. `mediaGc.ts` sends a `.glb` to the bucket, not to Cloudinary. `seller-item-copy-media` (Duplicate item) now also copies the model, poster and spin frames as new files (frames keep their order) and keeps every photo's, video's and 3D asset's option value ids.
- Why: B12 to B14 and C07 to C16 need media per option and a stored, validated 3D view.
- Who must act:
  - J01 (G03): call `item_check_media3d(item)` from `seller_check_item`; add the foreign key on option ids if wanted; make `item_options_apply` accept only photo/video ids as `mediaId` / `mediaIds`.
  - J02/J03 (client adapter): read `public_item_media3d` into `items.getDetail` (`view3d`, `view3dByOption`) with `resolveMedia3d`, and read `role` and `optionIds` from `media`.
- Request files: docs/requests/2026-11-12-g06-to-g03-check-media3d-and-media-ids.md, docs/requests/2026-11-12-g06-to-client-media3d-payload.md

## 2026-11-12 5.11: Admin spec rules editor (migration 0102)

- Contract: v1 (additive)
- Lane / author: Group 5, Prompt 5.11
- What changed:
  - `admin_spec_rows_list()` (reviewer, support, owner) returns `[{id, name, specRows}]` for active product types; `admin_save_spec_rows(p_id, p_rows)` (owner only) replaces one type's `specRows` and writes an audit row (`spec_rows.update`). Errors: `forbidden`, `type_not_found`, `invalid_spec_rows`, `too_many_required`.
  - SQL checks `spec_rows_valid` and `spec_condition_valid` mirror `checkSpecRows` and `checkCondition` in `shared/src/specRules`: slug keys, unique keys, level, input, label sets, choices, and conditions that point at another row of the same type.
  - Admin page `/admin/spec-rules` (nav "Spec rules", permissions `specrules.view` and `specrules.edit`): rows per type, level, input, label set or choices, "required when" and "shown only when" rules (one test, all or any), a four-required-row counter, and a preview of the seller form that evaluates the rules on sample answers.
- Not changed: the Product types page (Prompt 2.6) is not merged; the editor only changes `specRows`. Saving rules does not touch items that are already live; the gate applies when a seller next saves them.
- Who must act: Prompt 2.6 may link to `/admin/spec-rules` from its type editor.
- Request files: none

## 2026-11-13 1.11: size guides for drinks, bakery, wood, bags and shoes; lengths only convert (migration 0104)
- Contract: v1 (additive)
- Lane / author: seller + data
- What changed: seller guide kinds (shoe, clothing, bag, dimensions, drink, food) with their own starting tables; volume and weight read from size names ("750ml", "1kg"); a guide with no length column keeps `unit: null` (migration 0104, and `ownSizeChart`); `chartInUnit` and `canToggleUnit` now convert only length columns by header, so UK/US sizes, litres, grams, ages and counts are never converted (this also fixes admin shoe charts under the buyer's cm/inches switch).
- Why: a bottle of vodka, a loaf, a plank, a suitcase and a shoe are not sized the same way, and a numbers column is not always a length.
- Who must act: data: run supabase/catch-up-seller-size-guide.sql (0103 and 0104, safe to repeat).
- Request files: none

## 2026-11-13 1.12: size guide is easy to find; buyers always see the Size chart link
- Contract: v1 (additive, no migration)
- Lane / author: seller + client
- What changed: the seller "Size guide" step now also appears when the Specifications section has a Size row, and the Details step shows a "Does your item come in sizes?" card with an "Add a size guide" button for any item. An unknown item kind shows every kind's starting table up front. Buyers see a standalone "Size chart" link on items that have a guide but no size picker; the size axis detection no longer mistakes Volume/Weight amounts for colours.
- Who must act: none (redeploy the seller and client apps).
- Request files: none

## 2026-11-13 1.13: size guides for perfumes, paint, cement, nails, screws, bolts, wire, cable and tools
- Contract: v1 (additive, no migration)
- Lane / author: seller (shared)
- What changed: perfume, fragrance, cologne, parfum and deodorant names now get the drink (volume) table, with a new "Perfumes and sprays" table. A new "Hardware, paint and tools" kind (paint, cement, nails, screws, bolts, wire, cable, tools and similar names) with tables for paint and liquids, cement and bulk, fasteners, wire and cable, and tools. Hardware tables have no length columns, so buyers never see a cm/inch switch on them.
- Who must act: none (redeploy).
- Request files: none

## 2026-11-13 1.14: the item's product type is saved and read back; a failed later step no longer hides a saved item
- Contract: v1 (additive, no migration)
- Lane / author: seller
- What changed: `seller_save_item` already accepted `productTypeId` (0091) but the seller app never sent it, and the catalog read never returned it, so the type chosen in Add item / Edit item was lost after saving (the size guide kind, type-specific specification rows and the publish check all depend on it). `itemRow` now sends it (absent keeps it, null is "Other goods") and `catalogItem` returns `productTypeId`. If a step after the item is stored fails (size guide, brand link, media), the editor now says the item was saved and, for a new item, opens it for editing, so a retry no longer creates a duplicate.
- Who must act: none (redeploy the seller app).
- Request files: none

## 2026-11-13 1.15: save errors say what went wrong; the editor's re-reads after a save cannot fail it
- Contract: v1 (additive, no migration)
- Lane / author: seller
- What changed: `errorText` blamed "your connection" for every error it had no message for (a database function that is not installed yet, a product-type rule, an unmapped code). Now only a real network failure says that; a missing database update says so; any other unknown code is named. Messages added for `invalid_product_type`, `unknown_product_type`, `invalid_variants`, `invalid_price_tiers`, `tiers_need_from_price`, `invalid_unit`, `invalid_status`, `forbidden`; `type_not_allowed` in the item editor reads as a product-type refusal. After the item is stored, re-reading the options and the size guide to refresh the form can no longer turn a successful "Save and stay" into an error.
- Who must act: none (redeploy the seller app).
- Request files: none

## 2026-11-13 1.16: the editor sends the product type only when it changes
- Contract: v1 (additive, no migration)
- Lane / author: seller
- What changed: `seller_save_item` re-validates any `productTypeId` it receives (the type must be active and sellable by the shop). Since 1.14 the editor sent the stored type on every edit, so an item whose type was later switched off or restricted could not be saved at all. The editor now sends `productTypeId` only for a new item or when the seller changed it. Added `supabase/diagnose-item-save.sql` (read-only checks of the functions and columns saving needs) and `supabase/tests/seller-save-roundtrip.test.mjs`.
- Who must act: none for the app (redeploy the seller). Optional: run `supabase/diagnose-item-save.sql` in the SQL editor if saves still fail.
- Request files: none

## 2026-11-14 1.17: one catch-up script for a database that stopped part-way (saving items)
- Contract: v1 (no schema change)
- Lane / author: data
- What changed: added `supabase/catch-up-items.sql`, generated by `supabase/tools/build-catch-up.mjs`. It finds the first migration from 0038 on whose objects are missing and applies it and every later one in order, each in its own sub-transaction, then returns a table of what it applied. It does nothing on a current database. Tested against databases stopped after 0037, 0049, 0057, 0085, 0094 and 0099 and against a hand-patched 0085 + size-chart + size-guide catch-up state: every one ends with the same functions and columns as a fully migrated database, and saving and editing an item works. The seller app's "missing update" message now names the missing function.
- Who must act: run `supabase/catch-up-items.sql` once in the SQL editor (it is large; paste the whole file). Send back the result table if any row says SKIPPED.
- Request files: none

## 2026-11-14 1.18: catch-up-items.sql no longer reports 0086 as SKIPPED
- Contract: v1 (no schema change)
- Lane / author: data
- What changed: on a database that already had the size-chart catch-up, migration 0086 reported "SKIPPED: cannot drop columns from view" because the view `public_size_charts` already had its later (0093) columns. The generated script now drops that view before 0086 (0093 recreates it later in the same run), as `catch-up-size-charts.sql` already did. The earlier SKIPPED was harmless: the resulting functions and columns were identical to a full migration (tested).
- Who must act: nobody who already ran the first version; their database is correct. New runs show no SKIPPED row.
- Request files: none

## 2026-11-14 2.6: admin Product types page (migration 0108)

- Contract: v1 (additive)
- Lane / author: Group 2, Prompt 2.6
- What changed:
  - `admin_product_types_list()` (reviewer, support, owner) returns `{ types, departments, categories }`; `admin_save_product_type(p_id, p_type)` (owner only) creates or updates a type's name, department, categories, options (`axes`, at most 3, with suggested values) and `active` flag, and audits it as `product_type.create` or `product_type.update`.
  - `product_type_axes_valid` checks axis keys, labels, display kinds and suggested values.
  - Admin page `/admin/product-types` (permissions `producttypes.view`, `producttypes.edit`).
- Not changed: spec rows stay on `/admin/spec-rules`. Saving a type does not touch items that are already live.
- Who must act: nobody.
- Request files: none

## 2026-11-14 8.1: product relations and related ranking (migration 0109)

- Contract: v1 (additive)
- Lane / author: Group 8, Prompt 8.1
- What changed:
  - `product_relations` (type or department A "goes with" type or department B, weight 0-10, active). Ids are plain text with no foreign key (Prompt 11.1 adds them). Public read of active rows; written only by the admin functions.
  - `admin_product_relations_list()` (reviewer, support, owner), `admin_save_product_relation(from_kind, from_id, to_kind, to_id, weight, active)` and `admin_delete_product_relation(id)` (owner only), all audited as `product_relation.create|update|delete`.
  - `related_item_candidates(item_id, limit)` (anon): `{ item, relations, candidates }` for the buyer page; `null` when the item is not public. Candidates are listed, visible items of the related types and departments, this shop's first, never the item itself; sold-out, draft and hidden items are left out by `public_items`.
  - `rankRelated(item, candidates, { relations, page, pageSize })` in `shared/src/related`, exported from `@epicmkt/shared`: returns `{ items, page, pageSize, hasMore, total }`. At least 1 in 5 results of each page come from the viewed item's shop (rounded up, never more than that shop has); each result carries `fromThisShop`. Pages never repeat or skip; short pages are never padded.
- Not done (other prompts): the `items.getRelated(itemId, page)` client wrapper, the Recommend UI (8.5), the admin page (8.7).
- Who must act: apply migration 0109.
- Request files: `docs/requests/2026-11-14-8-1-to-client-items-get-related.md`
## B13: scale data is stored, and the product list carries `sizeValues` (migration 0110)
- Migration `0110_option_scales_sizes.sql` (renumbered from 0094 and 0100, which main took): an option axis may carry `scale` (a scale id) and each value `stored`
  ({scale, system?, value, unit?, width?, shape?}), the two optional fields the buyer's scale labels already read (`client/src/lib/scaleLabels.js`). Validated, cleaned, shown by
  `item_option_axes_public`, kept by Duplicate, remap and photo delete. Also fixes `item_option_axes_drop_media`, which dropped `dependsOn`.
- `products_snapshot` carries `size_values` per item; `/api/products` returns it as `sizeValues` on each product (the field `sizeFilters.js` reads). `public_item_size_values(p_limit)`
  returns every live item's values at once for the two fallback paths (the endpoint's page-the-views, and the browser's `getAllProducts`). Closes
  `docs/requests/2026-11-07-sizes-to-client-list-size-values.md`.
- `/api/products` now reads `psize` and `prange` (same parameters as the page address) and includes them in the canonical query.
- Contract change for the Options step: the axis `scale` was form-only (`shared/src/options/editor.test.js` said so). It is now sent with the axis, and each value's `stored` (what
  `scales.parse` read) with the value, when `OPTION_SCALES_STORED` is true (default; false returns to form-only). `optionsFromServer` keeps both, so an edit does not lose them.
- Deploy order: apply migration 0110 before the seller app ships. If it is not applied yet, the editor retries a refused save once without scale data (`saveWithScaleFallback`),
  so a seller can still save; the scale data is simply not stored until the migration is in. Items saved before have no `stored`, so they have no Size facets until saved again.
- `npm run migration:renumber -- <file>.sql --next [--write]` renumbers a migration that is not applied anywhere. When another migration already has the old number it does
  not rewrite "migration NNNN" in words (it lists those places), so it cannot change another migration's text.

## 2026-11-15 11.4: conformance suite (`npm run test:conformance`)

- What changed: `shared/src/conformance/` and `scripts/conformance.mjs`. Every live category (`client/src/data/categories.js`) and every product type (`PRODUCT_TYPES`) gets a generated sample item and goes through five stages: parse (the type and the scales it names), save (`storedOptions`, `checkItemDetail`, `checkItemAgainstProductType`), price (`priceFor`), publish gate (`specIssues`) and list payload (`checkItemListCard`). A category also sends a plain item with no type and no options through price, gate and list. The run prints one row per category and exits 1 on any failure; `--json` prints the result as data for the readiness page (Prompt 11.6).
- Which types a category may sell is read from the `product_types` seed in the migrations (`shared/src/conformance/seedMap.js`), so the database stays the source.
- Allow-list: no category id may appear as a quoted string in source outside data, tests, mocks, seeds and fixtures. Four files name categories today and are listed with a reason in `ALLOWED_CATEGORY_NAME_FILES`; each is a request to remove it (`docs/requests/2026-11-15-categories-hard-coded-in-source.md`).
- Release check: `npm run test:seller-backend` (and so `test:all`) now runs `test:conformance` after the migration check.
- No migration and no change to any shared export; nothing for other apps to do.

## 2026-11-15 11.5: plan limits and feature switches (migration 0111)

- What changed: `global_limits.<plan>` (standard, premium) may now carry three more keys, each stored only when it differs from the default: `options` `{ axes, values, variants }` (the key the seller editor already reads through `effectiveLimits`), `threeD` `{ models, spinFrames }` and `features` `{ options, threeD, recommend, delivery, demand }`. A plan can only lower a hard limit; a switch is on unless it is `false`, so every shop keeps what it has today.
- Read it with `planLimitValues(plan, limits)` and `planSwitches(plan, limits)` (`shared/src/planLimits.js`, exported from the barrel); validate with `checkPlanLimits`. `PLAN_LIMIT_RULES` takes its caps from `OPTION_LIMITS` and `MEDIA3D`, so they cannot drift.
- New RPCs: `admin_plan_limits()` (any admin) and `admin_save_plan_limits(plan, limits, reason)` (owner and finance; a change needs a reason; audited as `plan.limits`). The database repeats the shared rules; a db test runs the same boundary values through both.
- Admin: Plans page has a "Limits and features by plan" section with the live-shop impact shown before saving. Plan versions and the "N live, N versions" counts are untouched (limits are not plan versions).
- Not done here, by design: seller enforcement of the `threeD` limits and the `features` switches beyond what Prompt 3.1 does. Whoever builds each feature reads `planSwitches` / `planLimitValues`; nothing reads them yet except the existing `options` limits.

## 2026-11-15 11.6: category readiness and sandbox (admin)

- What changed: admin page `/admin/readiness` (Catalogue, next to Spec rules). Per category: plans priced, product types defined, spec rules valid, conformance result, preview item. Switching an existing category on from the Categories dialog is refused until it is ready, with the reasons and a link; switching off, and saving a category that is already on, are never blocked.
- Only a missing type does not block (most categories sell plain items); it shows as a note.
- Conformance result stored as data: `admin/src/data/conformanceResult.json`, written by `npm run conformance:write` (no timestamps, so a stale file is a plain diff). `scripts/conformance.test.mjs` fails when it is out of date, so run the command after changing a category or a product type.
- Sandbox: builds a throwaway item of a type in memory (card, options, price, publish gate, the payload the seller form would send); "leave the required answers empty" shows the seller's blocker messages. It saves nothing and touches no shop.
- `@epicmkt/shared/conformance` subpath export added (sample builders, `toListCard`); the barrel is unchanged so no app bundle grows.
- The database still checks only `plans_not_priced` on its own. The other readiness rules are the admin's, because the conformance result is a release artefact and not database data. Not done here: a database-level block, and a sandbox that writes a real draft item to a sandbox shop (it needs a sandbox business and a cleanup job; file a request if wanted).

## 2026-11-15 11.7: category kits (export, import, clone)

- What changed: admin page `/admin/kits` (Catalogue). Export a category's kit (types with options and spec rules, the size charts those types use, optionally all approved open values) as JSON. Import reads a kit, shows a per-item diff (new, changes, same, with notes) and applies it step by step. Clone copies a type under a new name, switched off, with no size chart attached.
- Kit format `epicmkt-kit` version 1: sorted and without environment ids, so the same category always exports the same text. `admin/src/lib/kit.js` holds the model and tests.
- An import only adds: it never removes a category from a type, a type from a size chart, or a value. Importing twice changes nothing the second time. Existing tags and shades are filled in, never overwritten.
- New RPC `admin_import_option_value(kind, label, fields)` (migration 0112; reviewer or owner; audited). Everything else reuses the existing save calls, so each change has its own audit row.
- An import is not one transaction. If a step is refused it stops, says how far it got, and what was applied stays applied; reading the kit again lists only what is left.
- Not done here: not checked in a real browser; the open values of a kit are global, since values belong to no category.

## 2026-11-15 11.1: the database hooks, joined (migration 0113)

- Checked, not changed: restriction (`items_restricted_type`), tier storage, flash validation (`flash_check_variants`), the price range and department columns, and the publish gate are triggers or steps of `seller_save_item` that every writer already passes through, so `seller_check_item` sees them too. `supabase/tests/wiring-fixtures.test.mjs` proves it with the phone, SanDisk, bread and printing fixtures.
- Added: `seller_check_item` appends the 3D issues (`media3d_view3d_missing_poster`, `media3d_spin_too_few_frames`, `media3d_spin_too_many_frames`, level warning) when asked for the publish view. `item_options_apply` accepts only photos and videos as a value's or variant's media. A value removed from an item is dropped from its photos' `option_ids`. A relation must point at a type or department that exists, and deleting a type or department deletes its relations.
- Not a foreign key, on purpose: media option ids and relation targets. The value lists live inside `items.option_axes`, and a relation names its target by kind, so a plain constraint cannot express them; triggers do. A direct insert of media with unknown option ids stays allowed as 0101 left it (its own test relies on it).
- Closes the open points of `docs/requests/2026-11-12-g06-to-g03-check-media3d-and-media-ids.md` and the `seller_check_item` half of `...g05-to-j01-publish-gate-wiring.md`.

## 2026-11-15 A18 / B22 / C17 / C18: delivery, set by the shop

- Finding: the live site had only `businesses.delivery_area` (free text, `seller_update_profile`, shown on the shop page). Delivery yes/no, fee and radius existed only in the demo category list (`backend/src/data/categories.js`). Nothing stored whether a shop delivers.
- New: migration 0114. `businesses.delivers`, `delivery_fee`, `delivery_radius_km`, `delivery_min_order`, `delivery_notes`; `business_delivery(b)`; `seller_set_delivery(offers, fee, radius_km, area, min_order, notes)` (audited, named errors `invalid_offers|fee|radius|min_order|area|notes`); `public_businesses.delivery` (last column) = `{ offers, fee, radiusKm, area, minOrder, notes }`, or `{ offers: false }`. A shop that already had a delivery area is backfilled as delivering.
- Shared: `deliveryInfo`, `deliveryReach` (inside / outside / unknown / none, 0.2 km edge tolerance), `checkDeliverySetting`, `DELIVERY_LIMITS`.
- Seller: Settings > Delivery (switch, fee, distance, minimum order, area, notes, a preview of what buyers read). `api.setDelivery` in live and mock.
- Buyer: the item page's Delivery row shows no delivery (pickup line and Directions), delivers inside / outside / unknown, free or priced, with a live-region announcement and "Use my location" / "Choose your town" (only on a tap; nothing asks the browser by itself). A payload with no `delivery` object shows nothing, so older pages are unchanged.
- Not done: delivery fee per order, couriers, address entry (out of scope). The item list payloads (`public_items`) do not carry the shop's delivery; the item page reads it from the business.

## A22 / B23 / C21 / C30: unmet demand (migration 0115)
- New table `unmet_demand` (one row per shopper hash, item, filter and day) and RPCs `log_unmet_demand`, `seller_unmet_demand(period)` and `admin_unmet_demand(period, category)`. Period is 7 or 30.
- `log_unmet_demand` sends filters only (never a name or device id), is rate limited (12/min per shopper, 300/min overall) and fails silently.
- Shared: `demand.js` (`noMatch`, `demandLine`, `demandSuggestion`, `demandCsv`).
- Buyer: no-match box on the item page offers the closest combinations and a "Let the seller know" button.
- Seller: `/business/demand`. Admin: `/admin/demand` with CSV export.

## A21 / B20 / C23: combine similar items and unit price (migration 0116)
- New tables `item_merges`, `item_redirects` (closed to everyone but the service). New RPCs: `seller_similar_item_groups()`, `seller_merge_items(ids, spec)`, `seller_undo_merge(merge)`, `seller_recent_merges()`, `public_item_redirect(item)` (anon), helper `item_similar_key(text)`.
- The FIRST id becomes the combined item (keeps photos, reviews and link); the others are hidden (`visible = false`) and redirect to it with the choice to preselect (`param` is the buyer's `?v=` text). Undo within 24 hours, refused once the options were edited.
- Shared: `unitPrice(price, size)` ("KES 150 per kg", "KES 4 per L"), `similarKey`, `similarGroups`, `suggestAxes`, `mergePreview`.
- Seller: `/business/catalog/merge`. Buyer: old item links redirect, and the Header slot shows the unit price line for weight and volume sizes.
- Not done: photos of the hidden items are not moved to the combined item; the item list payloads do not show "From" yet (C20).

## B11 / C13: quantity tiers, editor and display (migration 0117)
- New reads: `public_item_tiers(item)` (anon, public items only) and `seller_item_tiers(item)` (owner) return `{ tiers, mode, variants: [{ choice, tiers }] }`. Saving already worked (`seller_save_item` priceTiers / priceTierMode since 0094).
- Seller: price step shows "Quantity prices" for the price type "Starting from" (whole order or each band, up to 10 rows, preview "50 pages = KES 350 (whole) or KES 380 (graduated)"). Tiers of single combinations are read and kept but not edited yet.
- Buyer: item page shows the tier table with the buyer's tier marked, a quantity box with the total, and "Add N more for KES X each". The live detail carries `priceTiers`, `priceTierMode` and `optionVariants[].priceTiers`.

## B15: flash sale per option, seller side
- Shared: `seller/flashOptions.js` (`flashOptionRows`, `flashOptionTable`, `flashVariantFields`) on top of `validateFlashVariants`, the same rules as migration 0095. A single-price sale is unchanged.
- Seller: the new-sale form shows "Which options" for an item with options: every option, or only some with a discount type and value per option, the before and after table and the lowest sale price. `createFlashSale` sends `variantTarget` and `variantOverrides`; sale rows report "On N options only".

## A23 / C24 / B28: department browse and admin pages (migration 0118)
- `public_departments()`, `public_department_browse(dept, type, limit, offset)` -> `{department, type, total, items}` (items carry `business`), `public_shop_departments(business)` ("Other" last). All readable by anon.
- `admin_departments_list()` and `admin_save_department(id, fields)`; errors `invalid_id`, `invalid_name`, `name_taken`, `invalid_sort`, `invalid_active`, `department_in_use`; every change is audited.
- Shared: `departmentTrail`, `groupItemsByDepartment`, `isMixedShop` (`shared/src/browse.js`).
- Client: routes `/d/:department` and `/d/:department/:type`; breadcrumbs Home > Phones > Phone. Category routes unchanged.
- Admin: Departments and Type requests pages (uses the 0091 functions `admin_type_requests_list` and `admin_resolve_type_request`).
- Done later: the C26 Relations page (see "Seller gap fixes"). The department sections on a shop front use `public_shop_departments`.

## B17 / B18 / B19 / B21: the add flow (migration 0119)
- Add items page: four ways in (one item guided, many of the same kind, import a file, copy an item) and a "To finish" list of drafts with what each is missing (also live items that have a type but not its required rows).
- Table add at `/business/catalog/add/table`: columns from the type's required rows; paste from a spreadsheet; valid rows are saved and shown, rows with something missing are saved as drafts, rows that cannot be saved stay in the table.
- Fill from the name (`seller/src/lib/nameParse.js`): reads sizes with the scales and offers chips; nothing is saved until tapped. Duplicate guard on leaving the name box, from the shop's own list with `similarKey`.
- Shop memory (`seller/src/lib/shopMemory.js`): last brand, warranty and condition per type, on this device.
- `seller_set_item_types(p_ids uuid[], p_type text) -> { updated, skipped: [{ id, reason }] }` (reasons `has_type`, `needs_details`, `not_found`; errors `no_items`, `too_many_items`, `unknown_product_type`, `type_not_allowed`). Only `product_type_id` changes. A live item the type's required rows would block is skipped, not hidden.
- Shared (`shared/src/seller/bulk.js`): `typeTemplateHeaders`, `typeTemplateCsv`, `importRowsToFinish`, `setTypeReport`. Seller API: `setItemTypes`.
- Not done: imported rows do not get a type at import (the server import has no type field); photos cannot be pasted into the table.

## 3D views: viewer, model and spin uploads (B13, B14, C14–C16)

- `@epicmkt/ui/view3d` (+ `/spin`, `/model`): engine contract `createEngine`, `mount`, `setZoom` (1–4, step 0.5), `rotateBy`, `setAutoRotate`, `getState`, `destroy`. New dependency `three ^0.170.0` in `ui`; it is loaded only when a shopper opens the viewer (three chunk 688 kB, 177 kB gzip; engine chunks ~4 kB each).
- Client: `items.getView3d(itemId)` returns `{view3d, view3dByOption}` with urls (`resolveMedia3d`). Item options render a "View in 3D" button; model falls back to spin, then to photos. Reduced motion turns auto-turn off.
- Seller: `getItemMedia3d`, `uploadMedia3d`, `removeMedia3d` (contract, live, mock). A 3D view belongs to the whole item or to exactly one option value; a poster is required; model ≤ 15 MB, spin 12–72 pictures.
- No database change (uses migration 0101 and the existing edge functions).

## Seeds A24–A28: product types for fashion, electronics, cyber, food and health, home and auto

- Migration 0120 adds `product_types.extras jsonb` (object): `tiers`, `priceGrid`, `compat`, `sizeChart`, `open`, `measureUnit`, `dimensionProfile`, `dimensionsPerOption`, `capacityByStyle`, `packs`, `priceRule`.
- `validateProductType(type)` in shared (`{ ok, errors }`): axes (at most 3, scales exist, `dependsOn` names an earlier axis), spec rows (at most four required), tier shapes through `validateTiers`.
- `scripts/seeds/{fashion,electronics,cyber,foodHealth,homeAuto}.mjs` (111 types), `scripts/seeds/index.mjs` (`ALL_TYPES`, `seedProductTypes(db)`), `npm run seed:types`. Idempotent: upsert by id, missing departments created, an admin's `active = false` is kept.
- Where a table lists more than four required rows, the axes carry the first ones (colour, size, storage ...) and the rest of the spec rows are recommended.

## List cards: "From" price, options hint, lowest-price filter and sort (C20, C22)

- Product list rows carry `hasOptions` and `pricing.{hasRange, priceMin, priceMax}` (from `price_min`, `price_high`/`price_max`, `has_options`, migration 0096) on the products endpoint, its views fallback and the browser fallback. Items without a range carry none of them and are drawn and sorted exactly as before.
- `ProductTile` (ui) shows "From KES x" when `pricing.hasRange` (during a flash sale: the lowest flash price, with no struck-through regular price) and a small "Options" hint when `item.hasOptions`. Labels `from` and `options` are the caller's.
- The price filter, sort and price facet use the lowest price (`priceMin`, else the sale price).
- Size-aware filters (C22) were already in place: size keys group by scale, shoe system switch, length and screen-inch ranges, storage sorted with `compare`; covered by `sizeFilters.test.js` and `ProductFilters.sizes.test.jsx`.

## Join: quantity on the item page, phone fixture through the editor (11.2, 11.3, C11, C12)

- Item detail carries `quantityMode` ("units" | "measure" | "none") read from the item's product type (`product_types.quantity_mode`, public). No type or a failed read: no mode, and the page is as before.
- One quantity on the page (`ctx.qty`, `ctx.setQty`, `ctx.order`). A typed item that counts units or a measure (kg, m) gets a stepper with the total ("KES 48,000 for 2", "KES 800 per kg x 1.5 kg = KES 1,200"); minus stops at the least (1, or the measure's minimum), typed 0 and negatives are corrected, the maximum is the stock left. Quantity-tier items use the same quantity in their table.
- The message to the seller says what was chosen once the quantity is not 1 (or the amount is measured): "Hi, I'd like Samsung Galaxy S26, Grey, 256 GB, x2, KES 48,000 on EpicMKT". Quantity 1 keeps the plain message. A seller's own greeting still wins.
- Seller editor: a test builds the phone fixture (Black 25,000, Grey 24,000) through the real Options step and matches the contract fixture; seeded types drive axes and publish checks.

## Gap fixes: option count, department chips on the shop page, greeting with quantity, flash on ranged items

- Migration 0121: `public_items.option_count` (priced combinations that are not unavailable, or the older variants list; 0 with no options), carried by `products_snapshot`. Cards say "6 options" / "1 option" when the count is known and "Options" otherwise.
- Shop page: a row of department chips ("All", "Fashion 12", "Electronics 3", "Other") when the shop sells in more than one department; it filters the shop's items. Items carry `departmentId`.
- A seller's own greeting is kept; when the buyer chose a quantity other than 1 (or a measured amount) the choice follows it: "Hello! Is Fade in stock? (x3, KES 900)".
- A card for a ranged item in a flash sale shows "From" and the lowest price now, with no percentage badge (the discount differs by option).
- Stale `TODO(contract:*)` comments removed from code (migration history left as written).

## Seller gap fixes: photos on merge, per-combination tiers, typed import, photos in the add table, poster capture

- Migration 0122: merging similar items MOVES the hidden items' photos to the combined item (after its own), links each to its option (`value.mediaId` on the first axis, `option_ids` on the photo), and undo moves them back. The plan's photo limit still applies.
- Per-combination quantity prices are editable: each row of "Prices and stock" has "Own quantity prices" (only for the price type "Starting from"). The row sends `priceTiers` (null clears); `validateOptions` accepts the key; the mock stores and returns them (`getItemTiers().variants`).
- Migration 0123: an imported row may carry `product_type_id`; a type the shop may not sell, or an unknown one, skips only that row (reasons `type_not_allowed`, `unknown_product_type`). The import dialog gives every row the type chosen for the template.
- The add table takes photos: paste a picture into any cell of a row or use "+ Photo" (up to 5 per row, JPG/PNG/WebP). They are sent after the item is saved; one that fails is reported, the item stays.
- The model engine has `capture()` (a PNG of what the viewer shows); the 3D upload makes the poster from the preview by itself and has "Make the poster from the preview" / "Take a new poster from the preview".
- Migration 0124: plan switches are enforced. `global_limits.<plan>.features` (options, threeD, recommend, delivery, demand) can turn a feature off for a plan: the seller save refuses it, and buyers no longer see it (`business_delivery`, `public_item_media3d` and `related_item_candidates` answer as if the shop had none). Seller screens hide or explain the feature (`usePlanFeatures`).
- Delivery distance is by road. The shared `deliveryReach(shop, buyer, { roadKm })` uses the road distance when given, otherwise the straight line x 1.3 (`ROAD_FACTOR`, `basis: "estimate"`), and also returns `straightKm`. The shop page asks an OSRM-compatible service only when `VITE_ROUTING_URL` is set (two points, no cookies, 4 s timeout, cached); with none set nothing is sent. The text reads "about 4 km by road". The delivery fee follows the same distance.
- Admin Relations page (C26) at `/admin/relations`: lists, adds, re-weights, switches off and removes the type/department pairs behind "You may also like" (`admin_product_relations_list`, `admin_save_product_relation`, `admin_delete_product_relation`, migration 0109). Reviewers and support read; owners write.

## Made to measure is stored and on (0125)

- Migration 0125: `items.custom_size` (checked by `custom_size_valid`: 1 to 6 measurements with different names, cm or in, whole-KES prices, a price rule of "fixed" or "per-extra"), `seller_set_item_custom_size(item, config)` (the shop's own item, null clears, audited), `seller_item_custom_size(item)` and `public_item_custom_size(item)` (listed items only). Errors: `invalid_custom_size`, `item_not_found`.
- `CUSTOM_SIZE_STORED` is now `true`. The seller editor reads and writes it with its own calls (`getItemCustomSize`, `saveItemCustomSize`), like the size guide; a failed write is reported without undoing the item.
- Buyer page: item detail carries `customSize`. Under the options a "Made to measure" switch opens the measurement form; with every measurement valid the page shows the seller's price and the message to the seller reads "Hi, I'd like Ladies Ankara dress, Made to measure: Bust 92 cm, Waist 74 cm, Hips 91.4 cm, KES 3,200 on EpicMKT". Switching it off restores the plain message. The demo shop Urban Threads Boutique has one.
- The switch sits under all the options, not beside one axis's values (`axisKey` is stored for a later layout).
- Closes `docs/requests/2026-11-07-b07-to-data-custom-size-storage.md`.
- Seller: the hidden file inputs of the media manager now have names ("Choose photos or videos", "Take a photo", "Record a video").

## Store Selective order

- Store Selective (more from this store) orders the store's items by the shared `orderStoreItems`: same section, then name likeness to the item being viewed (another Ankara dress before a jacket), then flash sale, then newest. Demo and live alike.
- C19 ("Recommended", `items.getRelated`) is the version from the product search branch; an earlier separate "Goes well with this" section was folded into it when the two were merged, so the page has one recommendations section.

## Goes well with this vs Similar products, the item page layout, and a varied order

- Item page layout (desktop): the photos take the left column for the whole item; header, options, seller, description, Store Selective, Features & Specs and Item details are all in the right column beside them, so nothing scrolls under the sticky photos any more (it used to: the specs rows ran full width under them). Only "Goes well with this" and "Similar products" run full width below. Phones are unchanged (one column).
- "Goes well with this" means complements, not more of the same. `shared/src/related/complements.js`: every item gets a group from its NAME first (most specific phrase wins: "Gas regulator" is a gas accessory, "Phone repair" is a service, "Maize meal" is flour), else from its product type; `COMPLEMENTS` says which groups go with which and how strongly (pilau -> soda 10, juice 9, water 7; gas cylinder -> regulator/hose/burner 10, gas cooker 7, pots 5; bread -> spreads, milk, tea; phone -> case, screen protector, charger...). Services, medicine, liquor, staples and household goods have no partners, so a haircut has no section at all. Admin relations (product_relations) still add pairs on top.
- `rankRelated` now qualifies only complements and admin relations (the same type or department no longer qualifies: that is Similar), keeps 1 in 5 from this shop, puts every distinct product before repeats of the same product from more shops, and takes a `seed`.
- Live: `getRelatedPage` reads the item, finds partner items by the partner groups' words through `similar_item_candidates` (so untyped live items work), adds this shop's own items and the 0109 typed candidates when deployed, and ranks with the shared code. Demo: names decide (the stand-in kind relations are gone), and the demo shops gained food, grocery, bakery and gas items.
- Similar products stays "the same kind from other shops, across categories" (white bread at one bakery finds white bread at another bakery and at a supermarket; pilau finds pilau at other eateries).
- Order: one random seed per product per browser-tab session (`client/src/lib/visitSeed.js`). Similar products, Goes well with this and Store Selective rank by match quality first and shuffle only items that tie, with that seed: no shop's product is always first, but the order holds while someone browses, pages or comes back.
- Design: both sections are one carousel (`RecoCarousel`): title, "Page 1 of N", round arrows that move a page (swipe on a phone), cards with picture, name link, price with the discount and the struck regular price, shop with its tick, town and Closed. No reviews or ratings. The tab and section bar say "Goes well with" and "Similar products".

## 2026-11-18 1.19: the catch-up also comes in parts that fit the SQL editor
- Contract: v1 (no schema change)
- Lane / author: data
- What changed: `catch-up-items.sql` grew to about 1.2 MB and the Supabase SQL editor refuses it ("Query is too large to be run via the SQL Editor"). `supabase/tools/build-catch-up.mjs` now also writes `supabase/catch-up/part-NN-of-NN.sql`, each under 190 KB. Part 1 finds the first missing migration and keeps it in a temporary `catch_up` schema; each part applies its own migrations from that one on; the last part shows the whole log and removes the schema. A part run out of order stops and says which part is next; a part run again skips what it already applied. When nothing is missing, part 1 says so and the other parts are not needed. Tested on databases stopped after 0037, 0085, 0099, 0131 and 0135 (each part in its own session, as the editor runs them): every one ends with the same functions and columns as a full migration. A new test fails when the checked-in catch-up files are out of date. The Deploy Supabase workflow sends the parts through the SQL API in order.
- Who must act: in the SQL editor, run the parts in order (1, 2, ...) instead of the single file. Nobody whose database is current needs to run anything. The single file stays for psql.
- Request files: none

## 2026-11-18 1.20: item page sections the seller sets (migration 0138)
- Contract: v1 (new optional fields; nothing removed)
- Lane / author: data, seller, client
- What changed:
  - items.delivery: null (same as the shop), { mode: 'custom', fee, area, time, notes, pickup } or { mode: 'none', notes, pickup }. 'custom' needs the plan's delivery feature when saved and when shown.
  - items.notices: up to 3 notes buyers must see under "About this item" ({ tone: info|caution|warning, title ≤ 60, text ≤ 300 }).
  - items.gallery: up to 5 pictures shown above the videos ({ id, label ≤ 30, caption ≤ 140 }). items.brand_page: "From the brand" ({ banner, cards ≤ 8 with caption ≤ 80 }).
  - A new picture kind for these sections: item_media kind 'extra', role 'extra-image', upload purpose 'item_extra' (seller-media-ticket / seller-media3d-finalize). It never takes a photo slot and never shows among the photos; at most 80 per item. "What's included" photos may be extra pictures too.
  - seller_set_item_page(p_id, p_page) sets any of delivery, notices, gallery, brand and includeMedia in one call, then deletes the item's extra pictures nothing points at. seller_set_item_include_media (0137) now goes through it. seller_item_extras(p_item) lists them.
  - public_items appends delivery, notices, gallery (paths, sizes, label, caption) and brand_page (paths, sizes, captions). A duplicated item keeps its delivery and notes.
  - "What's included" lines are "Name: details"; the page shows the name in bold whatever was typed, and the editor refuses a picture without a name.
- Who must act: apply 0138 (the update file, or the catch-up parts), and deploy the new versions of seller-media-ticket and seller-media3d-finalize.
- Request files: none

## 2026-11-27 U1: an option combination can have its own unit

- Contract: v1 (additive, optional field)
- Lane / author: seller options and item page
- What changed:
  - `OptionVariant` gains an optional `unit` (text of 1 to 30 characters, or `null`/absent). `checkOptionVariant` accepts it. `publicOptions` and
    `public_item_options` return it on every `optionVariants` entry (`null` when the combination has none of its own).
  - `seller_save_item` takes `options.variants[].unit` (absent = leave alone, `null` or blank = clear, text = set; more than 30 characters is
    `invalid_variant`). `seller_item_options` returns it. `seller_duplicate_item` copies it. Migration `0159_variant_unit.sql`.
  - The item page shows the chosen combination's unit after the price and uses the item's unit when the combination has none.
  - Seller editor: a Unit field on every combination, a "set the unit for each size" panel, a prompt to show the price list or grid when the
    typed prices already differ, a note on combinations that would silently cost the item price, and the "far from the others" check now
    compares only combinations sold by the same unit.
- Why: one item sold as 3 cubes, a pack of 40 and a jar of 48 showed "KES 160 per 3 cubes" for the jar, and a correct KES 10 sachet price was
  flagged as a typing mistake next to the jar.
- Who must act: nobody. Apply migration 0159 before the editor release (an editor that sends `unit` needs it); older clients keep working.
- Request files: none

## 2026-11-27 U2: prices keep their cents; size price changes are logged

- Contract: v1 (additive history fields; no new validation)
- Lane / author: seller catalog, item history, pricing core
- What changed:
  - Prices keep two decimals end to end: KES 210.99 is charged and shown as 210.99, never 211. `shared/src/pricing/money.js` rounds half up to the
    cent (`wholeAmount` now returns a price to the cent, `lineTotal`, `percentOf`, offers, graduated tiers, flash prices, "pay X instead of Y" text).
    In the database `flash_discounted_price` and `item_denorm` (price_min / price_high) round to 2 decimals. Migration `0162_prices_keep_cents.sql`.
  - `item_history` gains rows with field `option_price:<size label>`, `option_sale_price:`, `option_status:` and `option_unit:` when a size's
    value changes, or when a size is added to an item that already had sizes. The History view shows them as "Price of <size>". Migration `0161_option_price_history.sql`.
  - Listing cards show "price varies" next to the options text when the price depends on the choice, instead of "From KES x" alone.
- Why: a stored 210.99 must not become 211, and a changed size price left no trace.
- Who must act: apply migrations 0161 and 0162. Nothing else changes for clients.
- Request files: none

## 2026-11-29 P1: admin flags list carries seller proofs (migration 0167)

- Contract: v1 (additive field on an admin RPC; no shared contract types change)
- Lane / author: admin moderation
- What changed:
  - `admin_flags_query` rows gain `attachments: [{ id, original_name, mime, size_bytes, status }]` (empty list when none; storage paths are never returned).
  - Admin API `getFlagProofUrl({ attachmentId })` (live: `admin-proof-url`; mock: same shape) returns `{ url, expiresIn: 60, name, mime, size }`. Errors: `not_found`, `forbidden`, `rate_limited`, `server_error`.
  - The Moderation > Flags tab shows each proof with an "Open" button that asks for a fresh URL on every click.
- Why: sellers upload proofs to admin-raised flags, but admins had no way to open them.
- Who must act: apply migration 0167 and deploy the admin app. `admin-proof-url` is already deployed.
- Request files: none

## 2026-11-29 P2: admin exports run in admin-export, in the admin's time zone

- Contract: v1 (additive request fields on the `admin-export` function; the default range zone changes from Nairobi to UTC)
- Lane / author: admin tables and exports
- What changed:
  - `admin-export` accepts `timeZone` (IANA name, default `UTC`) and `ids` (up to 10,000 row ids, to export just the admin's filtered view). `from` / `to` are calendar days in that zone; the file name carries the date in that zone.
  - Timestamp columns are ISO 8601 with the zone's offset (`2026-10-03T00:30:00+03:00`). Payments gain a `currency` column next to `amount_kes`, messages a `cost_currency` next to `cost_kes` (the code is read from the column name). The column allow-list is otherwise unchanged.
  - Admin API `exportDataset({ dataset, ids, from, to, timeZone })` (live: `admin-export`; mock: businesses only) returns `{ text, filename, rows, truncated }`. The Businesses CSV button and the bulk "Export" action use it; tables whose dataset the function does not cover keep the browser export.
- Why: the CSV button built files in the browser and skipped the role check, allow-list, row cap and audit row, and the function assumed Nairobi.
- Who must act: deploy the `admin-export` function and the admin app together. Callers that relied on Nairobi day boundaries must now pass `timeZone: "Africa/Nairobi"`.
- Request files: none

## 2026-11-29 P3: corrects P1: the admin flag attachments migration is 0168, not 0167

- Contract: v1 (no contract change; a number correction)
- Lane / author: admin moderation
- What changed: entry P1 above says migration `0167_admin_flag_attachments.sql`. Another lane took 0167 (`0167_catalogue_local_shops.sql`) at the same time, so the file is now `0168_admin_flag_attachments.sql`. Its content is unchanged.
- Why: two files cannot share a migration number.
- Who must act: apply 0168 (not 0167) for the admin proofs list. Anyone who already ran the old file under the 0167 name is fine: the function is re-runnable.
- Request files: none

## 2026-11-29 P4: seller account deletion is a request (migration 0169)

- Contract: v1 (new seller API method; new business status; one new change-request field)
- Lane / author: seller account and admin approvals
- What changed:
  - `seller_request_deletion(name)` no longer deletes. It hides the shop (status `deletion_requested`, previous status kept in `deletion_prev_status`) and files a `change_requests` row with field `deletion`. Public views, search, trending, flash and sitemap list only `live` shops, and the billing and lifecycle jobs list the statuses they work on, so the shop is hidden everywhere without touching them.
  - New seller API `cancelDeletion()` (live: `seller_cancel_deletion`, mock: same), allowed while the request is pending.
  - Admin decides in the existing Approvals queue (`admin_decide_change_request`, owner or reviewer): approve moves the shop to the recycle bin (`deleted`, `deleted_at` set); decline needs a reason of at least 5 characters and restores the previous status. The seller gets a message either way. Audit actions: `deletion_requested`, `deletion_cancelled`, `deletion_approved`, `deletion_declined` (system actor when it expired).
  - `deletion_requests_expire(14)`, run daily by pg_cron job `deletion-expiry`, approves requests nobody answered.
  - Seller settings: "Request deletion" / "Cancel deletion request"; the seller is no longer signed out.
- Why: instant deletion could not be undone and gave the team no chance to check for unpaid plans, open flags or a hijacked account.
- Who must act: apply 0169, re-run `supabase/cron/schedule.sql` (adds `deletion-expiry`), deploy seller and admin apps. Retention by country is not automated yet: approved shops sit in the existing recycle bin and follow its purge rules.

## 2026-11-29 G05: the mock `checkItem` answers like `seller_check_item`; the editor asks before publishing

- Contract: v1 (no version change; the live function already answered this way)
- Lane / author: seller (publish gate, task 9)
- What changed:
  - `seller/src/api/mock.js` `checkItem(id, fields)` now matches the database. Without `publish` in the fields the answer is `{ ok, issues }`. With `publish`
    (true or false) it also carries `spec: { blockers, warnings, score, canSave, canPublish, grandfathered }` and, for a saved item, the 3D warnings as
    `media3d_*` issues. With `publish: true` the spec blockers are added to `issues` as `spec_*` (`{ code, key, label, level, message }`) and make `ok` false.
  - The editor calls `checkItem(id, { ...fields, publish: true })` before it shows an item (the quality panel's 3D rows come from `getItemMedia3d`, not from
    this call). `errorText` words
    `publish_blocked` from its `details` list, so every place an item goes live shows the reasons.
- Why: the editor never asked the database before publishing, and the mock could not answer the publish form of the call.
- Who must act: nobody.
- Request files: docs/requests/2026-11-12-g05-to-j01-publish-gate-wiring.md

## 2026-11-29 R01: `submit_report` takes an optional item (migration 0173)

- Contract: v1 (additive)
- Lane / author: client and database (task 10)
- What changed:
  - `public.submit_report(p_business, p_reason, p_message, p_contact, p_item uuid default null)` replaces the four-argument function. A call with four named
    arguments still works and reports the whole business. With `p_item`, the item must belong to `p_business` and be one a visitor can see
    (`item_is_public`); otherwise the answer is `{ ok: false, error: 'not_found' }`. The same-day duplicate rule is per target (shop, or one item).
  - Client: `submitReport({ businessId, itemId?, reason, message, contact })` in `client/src/api/reports.js`; the mock `reportBusiness` takes `itemId` and
    stores it. `ReportDialog` takes an optional `item` (`{ id, name? }`).
  - Admin: no API change (`admin_reports_query` already returned `item_id` and `item_name`); the Reports tab links an item report to the catalogue tab,
    which opens searching for that item (`?tab=catalogue&q=<name>`).
- Why: buyers could only report a whole business, while admin moderation works per item.
- Who must act: nobody. Anything else that calls `submit_report` by position needs to keep passing four arguments or add the fifth.
- Request files: none

## 2026-11-29 P5: content editor for legal documents, FAQs and support contacts (migration 0172)

- Contract: v1 (new public read RPCs; new admin RPCs; new tables)
- Lane / author: admin content and client public pages
- What changed:
  - `legal_doc_versions`: immutable, versioned per key, locale and region (labels like `2026-11-29.1`). `legal_docs` is kept in step with the newest default-locale, region-less version, so existing readers (seller accept flow, `legal_accept`) keep working and old accepted versions stay readable.
  - `legal_doc_current(key, locale, region)` (public) returns the best match: exact, then language, then default language (`match` says which). `site_faqs` + `site_faqs_current(locale, region)` return one whole set from one tier, never mixed.
  - `site_config 'content'` holds the launch locales (English, Swahili) and the default; support contacts live in `site_config 'support'` (E.164 phones validated generically).
  - Admin RPCs `admin_content_config`, `admin_legal_list/get/save`, `admin_faqs_list`, `admin_faq_save/reorder/delete`, `admin_support_get/save`: owner only, reason of at least 5 characters, audited. Permissions `content.view` / `content.edit`; Admin page "Content".
  - Client: Terms, Privacy and FAQ read the database in the visitor's language and region, keeping the built-in text as the offline fallback; the seller legal dialog renders the same markdown subset.
- Why: legal text and FAQs were fixed in code, so any wording change needed a deploy and nothing was versioned or localised.
- Who must act: apply 0172, deploy client and admin. Seeds carry today's Terms, Privacy and 21 FAQs.
- Request files: none

## 2026-11-29 G05: `seller_bulk_items('show')` can skip publish-blocked items (migration 0174)

- Contract: v1 (additive, opt-in)
- Lane / author: seller and database (task 8)
- What changed:
  - `seller_bulk_items('show', ids, { skipBlocked: true })` tries each item on its own: the ones that pass go live, the ones `items_spec_gate` refuses
    (`publish_blocked`) stay as they are. Answer: `{ affected, skipped, blocked: [{ id, blockers: [{ key, label, message, ... }] }] }`; `skipped` counts the
    blocked items too. Only `publish_blocked` is caught; any other error still aborts the call. The audit entry lists the blocked ids.
  - Without `skipBlocked` nothing changes: all-or-nothing, raises `publish_blocked`. The item editor and the single-item Show/Hide keep that behaviour on purpose.
  - Seller mock `bulkItems` does the same. The catalogue's multi-select Show passes `skipBlocked: true`, shows "N now showing. M not published" with each
    item's reasons and a link to its editor, and leaves only the blocked items selected.
- Why: one item missing a required spec undid a bulk publish of dozens.
- Who must act: apply migration 0174 (and use the regenerated catch-up files if the database is behind).
- Request files: docs/requests/2026-11-12-g05-to-j01-publish-gate-wiring.md

## 2026-12-03 Delivery is yes or no; no delivery or overseas cost anywhere (migration 0181)

- Contract: v1 (breaking for the removed delivery cost fields and RPCs)
- Lane / author: database, seller and client
- What changed:
  - `seller_set_delivery(p_offers boolean)` replaces the fee, radius, minimum order and notes version. `public_businesses.delivery` is `{ offers, overseas }`.
  - Dropped: `businesses.delivery_fee`, `delivery_radius_km`, `delivery_min_order`, `delivery_notes`, `business_delivery_bands`, `seller_delivery_bands`, `seller_set_delivery_bands`.
  - An item keeps only its delivery mode: `null` (follows the shop), `{ "mode": "custom" }` (delivered) or `{ "mode": "none" }` (pickup only).
  - Overseas shipping shows countries and the seller's note, never a cost. Pickup-only items are not shipped abroad.
  - Seller: Settings > Delivery is one switch; the item editor chooses shop, delivered or pickup only. Buyers see no delivery fee, distance or free-delivery offer.
- Why: the seller only needs to say whether they deliver.
- Who must act: deploy the apps, then run 0181. It deletes the stored fees, radii, minimum orders, notes and bands.
- Request files: none

## 2026-12-06 "Works with" and "Fits" on the item page (migration 0183)

- Contract: v1 (additive)
- Lane / author: database, seller, admin and client
- What changed:
  - `items.works_with` is `null` or `{ label?, note?, partner?: { name, required }, result?, fits?: [text] }` (label 40, note 140, partner name 60, result 120, at most 30 fits of 40 characters; a partner or a fit is needed). `public_items.works_with` is appended at the end.
  - `seller_set_item_page` takes `worksWith` (`null` clears) and returns it. Errors: `invalid_works_with`, and `feature_off` (detail `works_with`) when the item's product type is not switched on.
  - A type is switched on by `product_types.extras.worksWith = { enabled, partners: [text] }` (at most 12 partners). The admin saves it with `admin_save_product_type` (`extras.worksWith`); `seller_product_types` returns `worksWith: { partners }` for switched-on types. Smart home, phone, computer, printer, auto and TV types start switched on.
  - `admin_clear_item_works_with(p_item, p_reason)` (owner, reviewer, support) empties an item's block with a reason of 5 or more characters, audited as `item.works_with_clear`.
- Why: compatibility-driven products (smart home, accessories, ink, auto parts) need to say what they work with and what is required.
- Who must act: run 0183 (after 0182 seasons; or the regenerated catch-up) after deploying the apps. Switching a type off later does not erase items' blocks; they keep showing but cannot be edited.
- Request files: none

## 2026-12-07 "Works with" switched on for every compatibility-driven goods type (migration 0184)

- Contract: v1 (additive)
- Lane / author: database, shared, seller
- What changed:
  - `shared/src/item/worksWithTypes.js` (`WORKS_WITH_TYPES`, `worksWithPartners`) lists the goods types that need it and their suggested partners; 0184 writes the same list to `product_types.extras.worksWith` and the stored type versions, only where a type has no setting yet or still has the 0183 default (admin edits are kept).
  - New types switched on: socket-switch, alarm-electric-fence, engine-oil, motorbike-parts-gear, large-battery, small-battery, solar-battery-inverter, solar-panel, circuit-breaker, water-dispenser-filter, lpg-accessories, hand-power-tools, appliance, watch. Existing ones get more precise partners.
- Why: seller and buyer needs differ by product (a bulb pairs with a smart hub, a tyre fits a vehicle, ink fits a printer model).
- Who must act: run 0184 after 0183 (or the regenerated catch-up).
- Request files: none

## 2026-12-28 Admin menu merged from 28 pages to 14; category kits removed

- Related screens are now views of one menu page (`admin/src/layouts/navConfig.js`). Every URL and permission is unchanged, except `/admin/kits`.
- Removed: the kits page (export, import, clone a type) and `admin/src/lib/kit.js`. The database function `admin_import_option_value` is left in place, unused by the admin.

## 2026-12-28 Business health score removed from the admin

- Removed: the Health column and filter in Businesses, the Health panel on a business page and the "Business health" section in Settings.
- The database is unchanged: the daily job still saves scores (`snapshot_business_health`), unused by the admin. Flags, reports and strikes stay.

## 2026-12-28 Business report download

- `admin-export` has a new dataset, `business_report` (owner and support; `ids` required): store and owner contact details joined from `businesses` and `applications`. Identity numbers, tax numbers and documents are not included. **The function must be redeployed.** No database change.
- Every CSV the admin saves now starts with who downloaded it and when, and its file name carries the time.
