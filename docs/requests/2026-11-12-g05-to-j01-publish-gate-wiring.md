# Publish gate: what J01 / 11.1 / the seller editor still wire in

- From: group 5 (5.4)      - To: J01, 11.1, seller editor (5.7)      - Date: 2026-11-12
- Status: open
- Contract: v1, "5.4" in docs/contracts/CHANGES.md

## Need
1. 11.1: call `item_check_publish(item jsonb)` where an item goes live. The table trigger `items_spec_gate` already refuses the transition with `publish_blocked`, so the call is for the message list, not for safety.
2. Seller editor: send `publish: true` in the fields of `seller_check_item` before Publish and `publish: false` for the quality panel; render `spec` (`blockers`, `warnings`, `score`) and the `spec_missing` / `spec_invalid` issues. Show `publish_blocked` from a save or a bulk show in words (its `detail` is a JSON list of `{key, label, message}`).
3. `seller_bulk_items('show')` fails the whole call when one item is blocked. If the UI should skip those items and report them, that change is in `seller_bulk_items` (not mine).
4. A06: when product types are loaded from the real list, their `spec_rows` must follow `SpecRowDef` (shared/src/specRules/rows.js); the table refuses more than four required rows.

## 5.8: spec overrides per combination
The Specifications tab merges `option.variant.specOverrides` (a `{ label: value }` map or a `[{ label, value, group? }]` list; a blank value hides the row) over the item's specs, and the Top highlights follow it. The client does not map `variants[].specOverrides` from `items.getDetail` into the selected option yet (`TODO(contract:3.2)` in `Details.jsx`), so today the table shows the item's own specs.

## Response (2026-11-29)

Item 2 is done in the seller editor. Before Publish it calls `seller_check_item` with `publish: true` and shows the server's reasons with a jump to the field
(editor/serverCheck.js). A quality-panel check with `publish: false` shows what only the database knows, such as a 3D view with no poster (useServerCheck.js).
`publish_blocked` is now worded by `errorText`, so the catalogue's Show, Hide-toggle and bulk-show paths say why too. The mock `checkItem` returns the same
shape as the database (supabase/tests/wiring-fixtures.test.mjs and seller/src/api/checkItem.parity.test.jsx pin both sides).

Item 3 is done (migration 0168, opt-in `skipBlocked`; the decision was to publish what passes and report the rest; all-or-nothing stays the default for the editor and single Show).

Still open: item 4 (A06 `spec_rows` shape), and 5.8 (the client does not read
`variants[].specOverrides` yet).
