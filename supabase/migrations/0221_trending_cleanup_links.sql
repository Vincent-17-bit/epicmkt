-- 0221_trending_cleanup_links.sql
-- Clean-up of what the old filter let through. Before 0220, a search like "evil.com" was stored as "evil com" (the dot became a space first), and
-- "www.shop" as "www shop". Those spaced-out forms sit in the raw log (search_events), in the daily totals the trending job adds up
-- (search_term_daily) and in the lists already built (search_trending). This removes them from all three. Only link-, domain- and phone-like
-- search TERMS are deleted: no store, product, offer, customer or account row is touched, and the hourly job rebuilds the lists on its own.
-- From 0220 on, log_search blocks all of these before they are recorded, so this is a one-off.
--
-- The domain endings used here are the unambiguous ones. "net", "club", "shop", "store", "me", "in" ... are left out because they are
-- ordinary words ("fishing net", "night club", "buy me") and a spaced-out form cannot be told from a normal search.

create or replace function pg_temp.junk(t text) returns boolean language sql immutable as $$
  select t ~ '(^| )(www|https?)( |$)'
      or t ~ '(^| )[[:alnum:]-]+ (com|org|xyz|biz|tk|gq|cf|ml|io|cc|ru|cn)( |$)'
      or t ~ '(^| )(wa me|t me|bit ly|tinyurl|goo gl|api whatsapp|telegram|discord gg)( |$)'
      or t ~ '([+]?[0-9][ .()-]?){7,}'
$$;

delete from public.search_events where pg_temp.junk(term);
delete from public.search_term_daily where pg_temp.junk(term) or pg_temp.junk(label);
delete from public.search_trending where pg_temp.junk(term) or pg_temp.junk(label);
