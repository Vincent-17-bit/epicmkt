# Read the 3D view and per-option media into the item detail (from A17 to client)

- From: G06 / A17      - To: client (J02/J03 adapter)      - Date: 2026-11-12
- Status: done (as a separate call: `items.getView3d`)
- Contract: v1, 2026-11-12 G06 A17

## Need
In the live adapter that builds `items.getDetail`: call `public_item_media3d(item)` and pass the result through `resolveMedia3d(payload, urlFor)` from `shared/src/media3d.js`. Put `view3d` on the detail and `view3dByOption` beside it. `urlFor(path, role)`: `model-glb` is a file in the Supabase bucket (`/storage/v1/object/public/seller-media/<path>`), `poster` and `spin-frame` are Cloudinary ids (`imageUrl`). Also keep `role`, `optionIds` and `id` on every `media[]` entry (`public_items.media` has them now). `has_3d` on the list payload is live.

## Why
C07 and C14 to C16 read `view3d` and `media[].optionIds`; the fixtures and the mock API have no such data until the adapter fills it.

## Meanwhile
C-lane prompts use a fixture plus `// TODO(contract:A17)`.

## Response

The live client calls `public_item_media3d` and passes the result through `resolveMedia3d` (client/src/api/flash/live.js, `getItemView3d`), returning
`{ view3d, view3dByOption }` with urls, or null when there is no 3D view. The item page reads it through `items.getView3d` (View3d/Entry.jsx picks the view of the
selected option, else the item's own), not as extra keys on `items.getDetail`. If a consumer needs them on the detail itself, that is a new request.
Checked against the code on 2026-11-29.
