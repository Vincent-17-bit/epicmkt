-- Read-only: option pictures that point at something other than a photo or a video.
--
-- Since migration 0113 item_options_apply refuses a spin frame, poster, model or extra picture as a value's mediaId or a combination's
-- mediaIds. Rows saved before that could still name one. The buyer page ignores them (the swatch falls back to its colour), so
-- nothing is broken for buyers; this query lists them so the seller can be asked to pick a photo. It changes nothing.
--
-- Run it in the Supabase SQL editor. No rows = nothing to do.

select 'value'::text as place, i.business_id, i.id as item_id, i.name as item_name,
       a.e ->> 'key' as axis, v.e ->> 'id' as option_value, im.id as media_id, im.kind as media_kind
  from public.items i
  cross join lateral jsonb_array_elements(case when jsonb_typeof(i.option_axes) = 'array' then i.option_axes else '[]'::jsonb end) as a(e)
  cross join lateral jsonb_array_elements(case when jsonb_typeof(a.e -> 'values') = 'array' then a.e -> 'values' else '[]'::jsonb end) as v(e)
  join public.item_media im on im.id::text = v.e ->> 'mediaId' and im.item_id = i.id
 where im.kind not in ('image', 'video')
union all
select 'combination', i.business_id, i.id, i.name, null, iv.combo_key, im.id, im.kind
  from public.item_variants iv
  join public.items i on i.id = iv.item_id
  cross join lateral unnest(iv.media_ids) as u(media_id)
  join public.item_media im on im.id = u.media_id and im.item_id = i.id
 where im.kind not in ('image', 'video')
 order by 2, 3, 1;
