-- 0189_live_needs_product_type.sql
-- A live item must say what it is. Drafts may stay untyped.
--
-- 0141 made seller_save_item refuse a NEW item with no product type. That left a hole: an untyped DRAFT (an import, a copy, an item from
-- before 0141) could still be switched live, and a live item could have its type cleared. The publish gate of 0099 now closes it:
--
--   1. items_spec_gate()      an UPDATE that publishes an item with no product type, or removes the type of a live one, is refused with
--                             publish_blocked. The detail carries the blocker { key productTypeId, code product_type_required }
--                             and the hint is 'product_type_required', so the editor, bulk Show (skipBlocked reports the item as
--                             blocked) and set_item_types (0119) already understand it: no new exception name to handle.
--                             "Other" (0141) is a real type and passes: a seller with no match chooses it, and ranking reads it as
--                             no evidence. An item that is live and never had a type stays live and editable (hide, show,
--                             price and spec changes still work); the seller's form asks for a type the next time it is saved.
--                             INSERT is not checked here, on purpose: 0141 already covers the seller path, imports and copies insert
--                             drafts, and an items default of "live" means a trigger on INSERT would reject every direct fixture insert.
--   2. item_type_review       the queue scripts/product-type-backfill.mjs fills with items whose name does not map to exactly one
--                             type, for an admin to settle. Service role only.
--
-- The SQL verdict item_check_publish() is deliberately unchanged: it mirrors shared/src/specRules, which has no type rule, and the editor
-- asks for the type through validateItemForm({ live }) before it ever publishes. The trigger is the guarantee.
-- Additive and re-runnable. Rollback: restore items_spec_gate() from 0099.

create or replace function public.items_spec_gate() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_live_new boolean := not new.draft and new.visible;
  v_live_old boolean := false;
  v_edit boolean := false;
  v_publish boolean;
  r jsonb;
begin
  if tg_op = 'INSERT' then
    new.spec_gate_exempt := false;
  else
    v_live_old := not old.draft and old.visible;
    v_edit := (new.product_type_id, new.specs, new.option_axes, new.brand, new.pack_size, new.includes)
      is distinct from (old.product_type_id, old.specs, old.option_axes, old.brand, old.pack_size, old.includes);
    new.spec_gate_exempt := old.spec_gate_exempt and not v_edit;
  end if;
  if not v_live_new then return new; end if;
  v_publish := not v_live_old;
  if not (v_publish or v_edit) then return new; end if;
  if tg_op = 'UPDATE' and v_publish and not v_edit and old.spec_gate_exempt then return new; end if;

  -- Going live untyped, or dropping the type of a live item. A live item that never had a type stays editable (0141: "old untyped items stay
  -- editable without forcing a type"); the seller's form still asks for one.
  if tg_op = 'UPDATE' and nullif(btrim(coalesce(new.product_type_id, '')), '') is null and (v_publish or old.product_type_id is not null) then
    raise exception 'publish_blocked' using errcode = 'P0001', hint = 'product_type_required',
      detail = jsonb_build_array(jsonb_build_object('key', 'productTypeId', 'label', 'Product type', 'level', 'required',
        'code', 'product_type_required', 'message', 'Choose a product type'))::text;
  end if;

  r := public.item_spec_issues(jsonb_build_object('productTypeId', new.product_type_id, 'specs', new.specs, 'brand', new.brand,
    'packSize', new.pack_size, 'includes', to_jsonb(new.includes), 'axes', coalesce(new.option_axes, '[]'::jsonb)), false);
  if jsonb_array_length(r -> 'blockers') > 0 then
    raise exception 'publish_blocked' using errcode = 'P0001', detail = (r -> 'blockers')::text;
  end if;
  new.spec_gate_exempt := false;
  return new;
end $$;

create table if not exists public.item_type_review (
  item_id uuid primary key references public.items(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  item_name text not null,
  reason text not null check (reason in ('no_match', 'several_match', 'needs_details')),
  candidates jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists item_type_review_status_idx on public.item_type_review (status, created_at);
alter table public.item_type_review enable row level security;
revoke all on public.item_type_review from public, anon, authenticated;
grant all on public.item_type_review to service_role;
