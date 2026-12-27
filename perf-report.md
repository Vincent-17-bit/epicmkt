# Performance report

Medians of 3 runs, cold cache, service worker off. "Data" is Supabase and /api requests; "serial" counts data requests that started after another had finished; "hops" is the longest such chain. Local numbers use made-up data (scripts/perf/mock-supabase.mjs) and are for comparing before with after, not for quoting as live speed.

## local mock, mobile

| Page | Requests | Data | Serial | Hops | KiB | First content (ms) | Settled (ms) |
|---|---|---|---|---|---|---|---|
| Home | 87 | 29 | 28 | 9 | 765 | 7720 | 20789 |
| Category | 70 | 27 | 26 | 6 | 583 | 7720 | 16554 |
| Search | 49 | 8 | 7 | 3 | 550 | 7736 | 13198 |
| Business | 83 | 20 | 19 | 6 | 882 | 9788 | 22256 |
| Product (scrolled) | 141 | 69 | 68 | 19 | 960 | 13364 | 29873 |
| Flash sales | 61 | 7 | 6 | 3 | 712 | 8468 | 17786 |
| Offers | 54 | 8 | 7 | 4 | 555 | 8824 | 14124 |

## local mock, desktop

| Page | Requests | Data | Serial | Hops | KiB | First content (ms) | Settled (ms) |
|---|---|---|---|---|---|---|---|
| Home | 93 | 20 | 19 | 11 | 919 | 220 | 986 |
| Category | 57 | 9 | 8 | 4 | 687 | 232 | 496 |
| Search | 49 | 8 | 7 | 4 | 550 | 172 | 288 |
| Business | 85 | 20 | 19 | 11 | 903 | 192 | 580 |
| Product (scrolled) | 154 | 72 | 71 | 28 | 1047 | 232 | 6341 |
| Flash sales | 68 | 9 | 8 | 6 | 769 | 212 | 602 |
| Offers | 54 | 8 | 7 | 4 | 555 | 196 | 243 |

## Data requests per page (local, mobile, first run)

- **Home:** public_flash_sales, /api/rate, site_config, /api/browse, public_businesses, rpc/get_server_time, rpc/season_live, /api/browse, public_businesses, public_items, public_items, public_items, public_items, public_items, public_items, public_items, public_items, public_flash_sales, public_flash_sales, rpc/public_items_tier_from, public_businesses, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, public_offers, rpc/public_items_tier_from
- **Category:** public_flash_sales, /api/rate, site_config, /api/browse, /api/browse, /api/browse, public_businesses, rpc/get_server_time, rpc/season_live, public_businesses, public_businesses, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, public_offers, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, public_offers, rpc/public_items_tier_from, rpc/public_items_tier_from
- **Search:** public_flash_sales, /api/rate, site_config, /api/browse, rpc/season_live, /api/browse, /api/browse, rpc/get_server_time
- **Business:** public_flash_sales, /api/rate, public_businesses, public_businesses, rpc/get_server_time, rpc/season_live, site_config, /api/browse, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, public_offers, rpc/public_items_tier_from, official_stores, rpc/public_shop_departments, /api/browse, rpc/log_business_event
- **Product (scrolled):** public_flash_sales, /api/rate, rpc/season_live, site_config, rpc/get_server_time, public_businesses, public_businesses, rpc/public_item_redirect, rpc/public_item_options, rpc/public_item_tiers, rpc/public_item_custom_size, public_items, public_flash_sales, public_offers, rpc/zoom_settings, rpc/season_item, rpc/public_item_media3d, rpc/log_business_event, /api/browse, public_businesses, public_businesses, public_items, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, rpc/public_items_tier_from, public_flash_sales, rpc/public_items_tier_from, public_items, public_items, rpc/related_item_candidates, public_businesses, public_items, rpc/similar_item_candidates, rpc/similar_item_candidates, public_items, public_businesses, public_businesses, public_flash_sales, public_flash_sales, public_flash_sales, public_offers, rpc/public_items_tier_from, rpc/public_items_tier_from, official_stores, public_businesses, rpc/public_item_options, rpc/public_item_tiers, rpc/public_item_custom_size, public_items, public_flash_sales, public_businesses, rpc/public_item_options, rpc/public_item_tiers, rpc/public_item_custom_size, public_items, public_flash_sales, public_businesses, rpc/public_item_options, rpc/public_item_tiers, rpc/public_item_custom_size, public_items, public_flash_sales, public_offers, public_offers, public_offers
- **Flash sales:** public_flash_sales, /api/rate, rpc/season_live, site_config, rpc/get_server_time, public_businesses, /api/browse
- **Offers:** public_flash_sales, /api/rate, rpc/season_live, site_config, public_businesses, rpc/get_server_time, /api/browse, public_offers
