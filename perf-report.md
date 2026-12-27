# Performance report

Medians of 3 runs, cold cache, service worker off. "Data" is Supabase and /api requests; "serial" counts data requests that started after another had finished; "hops" is the longest such chain. Local numbers use made-up data (scripts/perf/mock-supabase.mjs) and are for comparing before with after, not for quoting as live speed.

## local mock, mobile

| Page | Requests | Data | Serial | Hops | KiB | First content (ms) | Settled (ms) |
|---|---|---|---|---|---|---|---|
| Home | 87 | 29 | 28 | 9 | 765 | 7600 | 19317 |
| Category | 72 | 27 | 26 | 6 | 665 | 7636 | 16319 |
| Search | 49 | 8 | 7 | 3 | 550 | 7612 | 13075 |
| Business | 83 | 20 | 19 | 7 | 882 | 9676 | 22106 |
| Product (scrolled) | 141 | 69 | 68 | 19 | 957 | 13352 | 29877 |
| Flash sales | 61 | 7 | 6 | 3 | 712 | 8412 | 17787 |
| Offers | 54 | 8 | 7 | 4 | 555 | 8792 | 14159 |

## local mock, desktop

| Page | Requests | Data | Serial | Hops | KiB | First content (ms) | Settled (ms) |
|---|---|---|---|---|---|---|---|
| Home | 93 | 20 | 19 | 9 | 919 | 172 | 556 |
| Category | 57 | 9 | 8 | 5 | 687 | 176 | 432 |
| Search | 49 | 8 | 7 | 5 | 550 | 164 | 229 |
| Business | 85 | 20 | 19 | 9 | 903 | 168 | 476 |
| Product (scrolled) | 152 | 72 | 71 | 28 | 1023 | 220 | 6202 |
| Flash sales | 68 | 9 | 8 | 5 | 769 | 180 | 396 |
| Offers | 55 | 9 | 8 | 5 | 556 | 184 | 236 |

## Data requests per page (local, mobile, first run)

- **Home:** public_flash_sales, /api/rate, /api/browse, rpc/season_live, site_config, /api/browse, public_businesses, rpc/get_server_time, public_businesses, public_items, public_items, public_items, public_items, public_items, public_items, public_items, public_items, public_flash_sales, public_flash_sales, rpc/public_items_tier_from, public_businesses, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, public_offers, rpc/public_items_tier_from
- **Category:** public_flash_sales, /api/rate, /api/browse, site_config, /api/browse, rpc/get_server_time, public_businesses, rpc/season_live, /api/browse, public_businesses, public_businesses, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, public_offers, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, public_offers, rpc/public_items_tier_from, rpc/public_items_tier_from
- **Search:** public_flash_sales, /api/rate, site_config, /api/browse, rpc/season_live, /api/browse, /api/browse, rpc/get_server_time
- **Business:** public_flash_sales, /api/rate, site_config, rpc/season_live, rpc/get_server_time, public_businesses, public_businesses, /api/browse, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, public_offers, rpc/public_items_tier_from, official_stores, rpc/public_shop_departments, /api/browse, rpc/log_business_event
- **Product (scrolled):** public_flash_sales, /api/rate, rpc/season_live, rpc/get_server_time, public_businesses, public_businesses, rpc/public_item_redirect, site_config, rpc/public_item_options, rpc/public_item_tiers, rpc/public_item_custom_size, public_items, public_flash_sales, public_offers, rpc/zoom_settings, rpc/season_item, rpc/public_item_media3d, rpc/log_business_event, public_businesses, /api/browse, public_businesses, public_items, public_items, rpc/public_store_tier_from, public_gallery_photos, public_staff, public_timetable, rpc/public_item_views, rpc/public_items_tier_from, public_flash_sales, rpc/public_items_tier_from, public_items, public_items, rpc/related_item_candidates, public_businesses, public_items, rpc/similar_item_candidates, rpc/similar_item_candidates, public_items, public_businesses, public_businesses, public_flash_sales, public_flash_sales, public_flash_sales, public_offers, rpc/public_items_tier_from, rpc/public_items_tier_from, official_stores, public_businesses, rpc/public_item_options, rpc/public_item_tiers, rpc/public_item_custom_size, public_items, public_flash_sales, public_businesses, rpc/public_item_options, rpc/public_item_tiers, rpc/public_item_custom_size, public_items, public_flash_sales, public_businesses, rpc/public_item_options, rpc/public_item_tiers, rpc/public_item_custom_size, public_items, public_flash_sales, public_offers, public_offers, public_offers
- **Flash sales:** public_flash_sales, /api/rate, /api/browse, public_businesses, rpc/get_server_time, rpc/season_live, site_config
- **Offers:** public_flash_sales, /api/rate, site_config, /api/browse, public_businesses, rpc/get_server_time, rpc/season_live, public_offers
