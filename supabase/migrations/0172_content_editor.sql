-- 0172: content editor. Terms, Privacy, site FAQs and support contacts are edited by the owner in Admin > Content and read by the apps.
--
--   * legal_doc_versions: every save INSERTS a new version, per key, locale and region (jurisdiction). A version is never edited or
--     deleted (trigger), so what a seller accepted can always be shown again, in full, to that seller or to a regulator.
--     legal_docs (read by the application form, which records the version a seller accepted) follows the newest version in the
--     default locale for everywhere, so that flow keeps working unchanged.
--   * site_faqs: the FAQ page, by locale and region, sortable, with a published flag. (The older `faqs` table is each shop's own FAQ.)
--   * site_config 'support': several contact channels with international phone numbers, and opening hours with an explicit time zone.
--   * site_config 'content': { defaultLocale, locales } - the locales the editor offers and the fallback language.
--   Reading a document or the FAQ list falls back: requested locale (and region) -> default locale -> the static text shipped in the apps.
-- Today's static Terms, Privacy and FAQ text is seeded so nothing goes blank. Re-runnable.

insert into public.site_config (key, value) values ('content', '{"defaultLocale": "en", "locales": ["en", "sw"]}'::jsonb)
on conflict (key) do nothing;

create or replace function public.content_default_locale() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select c.value ->> 'defaultLocale' from public.site_config c where c.key = 'content'), 'en')
$$;
grant execute on function public.content_default_locale() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- Legal documents, versioned
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.legal_doc_versions (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  key text not null check (key in ('terms', 'privacy')),
  locale text not null default 'en' check (locale ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'),
  region text not null default '' check (region = '' or region ~ '^[A-Z]{2}$'),
  version text not null check (char_length(version) between 1 and 40),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 20 and 200000),
  key_points jsonb not null default '[]' check (jsonb_typeof(key_points) = 'array'),
  reason text,
  created_by uuid,
  published_at timestamptz not null default now(),
  unique (key, locale, region, version)
);
create index if not exists legal_doc_versions_lookup on public.legal_doc_versions (key, locale, region, seq desc);

create or replace function public.legal_doc_versions_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'version_immutable' using errcode = 'P0001', detail = 'A published legal version is never changed. Save a new version instead.';
end $$;
drop trigger if exists t_legal_versions_immutable on public.legal_doc_versions;
create trigger t_legal_versions_immutable before update or delete on public.legal_doc_versions
  for each row execute function public.legal_doc_versions_immutable();

alter table public.legal_doc_versions enable row level security;
drop policy if exists "public read legal versions" on public.legal_doc_versions;
create policy "public read legal versions" on public.legal_doc_versions for select to anon, authenticated using (true);
grant select on public.legal_doc_versions to anon, authenticated;
grant all on public.legal_doc_versions to service_role;

-- The application form still reads legal_docs: keep it on the newest version in the default locale for everywhere.
create or replace function public.legal_doc_versions_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.locale = public.content_default_locale() and new.region = '' then
    insert into public.legal_docs (key, version, title, body, key_points) values (new.key, new.version, new.title, new.body, new.key_points)
    on conflict (key) do update set version = excluded.version, title = excluded.title, body = excluded.body, key_points = excluded.key_points;
  end if;
  return null;
end $$;
drop trigger if exists t_legal_versions_sync on public.legal_doc_versions;
create trigger t_legal_versions_sync after insert on public.legal_doc_versions for each row execute function public.legal_doc_versions_sync();

-- History first: whatever legal_docs holds today becomes the first stored version, so a version a seller already accepted is kept.
insert into public.legal_doc_versions (key, locale, region, version, title, body, key_points, reason, published_at)
select d.key, public.content_default_locale(), '', d.version, d.title, d.body, d.key_points, 'Existing version', d.updated_at
  from public.legal_docs d
 where not exists (select 1 from public.legal_doc_versions v where v.key = d.key and v.locale = public.content_default_locale() and v.region = '' and v.version = d.version);

-- The newest version for a locale and region, with the fallback chain: requested locale (region-specific first) -> default locale.
-- `match` says how far it fell back: exact, locale (no text for that region) or default (no text in that language).
create or replace function public.legal_doc_current(p_key text, p_locale text default null, p_region text default '') returns jsonb
language sql stable security invoker set search_path = public as $$
  select to_jsonb(r) from (
    select v.key, v.locale, v.region, v.version, v.title, v.body, v.key_points, v.published_at,
           case when v.locale = lower(coalesce(p_locale, '')) and v.region = upper(coalesce(p_region, '')) then 'exact'
                when v.locale = lower(coalesce(p_locale, '')) then 'locale' else 'default' end as match
      from public.legal_doc_versions v
     where v.key = p_key
       and (v.locale in (lower(coalesce(p_locale, '')), public.content_default_locale()))
       and v.region in (upper(coalesce(p_region, '')), '')
     order by (v.locale = lower(coalesce(p_locale, ''))) desc, (v.region <> '' and v.region = upper(coalesce(p_region, ''))) desc, v.seq desc
     limit 1) r
$$;
grant execute on function public.legal_doc_current(text, text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- Site FAQs
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.site_faqs (
  id uuid primary key default gen_random_uuid(),
  locale text not null default 'en' check (locale ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'),
  region text not null default '' check (region = '' or region ~ '^[A-Z]{2}$'),
  group_key text not null check (group_key ~ '^[a-z0-9-]{2,40}$'),
  group_title text not null check (char_length(group_title) between 2 and 80),
  question text not null check (char_length(question) between 3 and 300),
  answer text not null check (char_length(answer) between 1 and 3000),
  link_to text check (link_to is null or link_to ~ '^(/[A-Za-z0-9_/#?=&.-]*|https://[^ ]+)$'),
  link_label text check (link_label is null or char_length(link_label) between 1 and 80),
  sort integer not null default 0,
  published boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  check ((link_to is null) = (link_label is null))
);
create index if not exists site_faqs_lookup on public.site_faqs (locale, region, sort);
alter table public.site_faqs enable row level security;
drop policy if exists "public read published site faqs" on public.site_faqs;
create policy "public read published site faqs" on public.site_faqs for select to anon, authenticated using (published);
grant select on public.site_faqs to anon, authenticated;
grant all on public.site_faqs to service_role;


  insert into public.legal_doc_versions (key, locale, region, version, title, body, key_points, reason)
  select 'terms', public.content_default_locale(), '', to_char(now() at time zone 'UTC', 'YYYY-MM-DD') || '.1', $q$Terms of Service$q$,
         $q$## Acceptance of these terms

These Terms of Service (the “Terms”) form a binding agreement between you and EpicMKT (“EpicMKT”, “we”, “us”) and govern your access to and use of the EpicMKT website, web application and related services (the “Service”).

By accessing or using the Service you confirm that you have read, understood and agree to be bound by these Terms and by our [Privacy Policy](/privacy) and [Cookie notice](/cookies). If you do not agree, you must stop using the Service.

You must be at least 18 years old, or have the consent of a parent or guardian, to use the Service. If you use the Service on behalf of a business, you confirm that you have authority to bind that business to these Terms.

## The Service

EpicMKT is an online directory that helps people in Kenya discover local businesses and contact them by telephone, WhatsApp or by following directions. We provide the platform on which businesses publish their details; we do not own, operate, supply or control the businesses listed.

We may change, suspend or discontinue any part of the Service at any time, and we do not promise that it will be uninterrupted or error free.

## Your dealings with businesses

EpicMKT is not a party to any transaction between you and a business. We do not take orders, make bookings, arrange deliveries, hold funds or process payments.

Any enquiry, order, booking, price, delivery, payment, refund, warranty or dispute is agreed and carried out solely between you and the business concerned. You are responsible for deciding whether to deal with a business and for taking reasonable precautions, such as confirming details before you pay and inspecting goods or services.

EpicMKT will never ask you for money on behalf of a business. If someone claiming to represent EpicMKT asks you for payment for a purchase, do not pay and [report it to us](/contact).

## Acceptable use

You agree that you will not:

- use the Service for any unlawful, fraudulent, harassing, defamatory or misleading purpose;
- submit false reports, or content that infringes the rights of any person;
- scrape, harvest, copy or systematically extract data from the Service, or use automated means to access it, except as we expressly permit in writing;
- interfere with, probe, overload or attempt to gain unauthorised access to the Service, its servers or its security features;
- introduce malware or any code intended to damage or disrupt the Service or another person’s device;
- impersonate any person or business, or misrepresent your affiliation with one.

Misuse of the Service may constitute an offence under the Computer Misuse and Cybercrimes Act, 2018, and we may report it to the authorities.

## Listing information

Business names, descriptions, prices, offers, photographs, availability and opening hours are supplied by the businesses themselves. We take reasonable steps to keep the directory accurate but we do not warrant that any listing is complete, current or correct.

Opening status is calculated from the hours a business has set, in East Africa Time. Prices and stock can change without notice, so please confirm anything important with the business directly.

A **Verified** badge means that we have checked certain details submitted by a business. It is not an endorsement, and it is not a guarantee of quality, safety, legality or conduct. A **Featured** label indicates a paid Premium listing.

## Business owners

If you list a business, you must also accept the Seller Terms presented during application, which apply in addition to these Terms. In the event of conflict, the Seller Terms prevail for matters relating to your listing.

- You are solely responsible for the accuracy, legality and currency of everything you publish, including prices, offers and photographs.
- You warrant that you own or are licensed to use the content you upload and that it does not infringe any third-party right.
- You must honour the prices and offers you advertise and comply with all laws that apply to your business, including consumer protection law.
- Listing fees are payable monthly for the Standard or Premium plan, as set out when you apply. Fees are for the listing service and are not connected to any sales you make.
- We may edit, suspend or remove any listing that is inaccurate, misleading, unlawful, in breach of these Terms or unpaid.

## Reports and moderation

You can report a listing or a price that you believe to be wrong, misleading or unlawful. We review reports in good faith and may correct, suspend or remove a listing as we consider appropriate. We are not obliged to act on every report and we are under no general duty to monitor listings.

If you believe content on the Service infringes your intellectual property or other rights, send us a notice through the [contact page](/contact) identifying the content, the right concerned and your contact details.

## Intellectual property

The EpicMKT name, logo, design, software and the compilation of the directory are owned by or licensed to EpicMKT and protected by Kenyan and international law. We grant you a limited, revocable, non-exclusive, non-transferable licence to use the Service for its intended purpose.

Content published by businesses remains theirs. By publishing it on EpicMKT, a business grants us a non-exclusive, royalty-free licence to host, display, reproduce and promote it in connection with the Service.

## Third-party services and links

The Service relies on and links to services we do not control, including telephone and WhatsApp, map and navigation applications and OpenStreetMap. Your use of them is governed by their own terms and privacy policies, and we are not responsible for their content or practices.

## Disclaimer of warranties

To the fullest extent permitted by law, the Service is provided “as is” and “as available”, without warranties of any kind, whether express or implied, including warranties of accuracy, fitness for a particular purpose and non-infringement.

We do not warrant the quality, safety, legality or availability of any goods or services offered by a listed business, or the conduct of any business or user.

## Limitation of liability

To the fullest extent permitted by law, EpicMKT and its directors, officers, employees and agents will not be liable for any indirect, incidental, special or consequential loss, or for loss of profit, revenue, data or goodwill, arising out of or in connection with the Service, your dealings with any business, or your reliance on any listing.

Where liability cannot be excluded, our total aggregate liability to you for all claims arising from the Service will not exceed the amount, if any, you paid to EpicMKT in the twelve months before the claim arose.

Nothing in these Terms excludes or limits liability for death or personal injury caused by negligence, for fraud, or any liability or right that cannot lawfully be excluded or limited, including your rights under the Consumer Protection Act, 2012.

## Indemnity

You agree to indemnify and hold harmless EpicMKT from claims, losses and reasonable costs, including legal fees, arising from your breach of these Terms, your unlawful use of the Service, or content you publish that infringes the rights of another person.

## Suspension and termination

We may suspend or terminate your access to the Service, or remove your content, at any time and without notice if we reasonably believe you have breached these Terms or the law, or to protect the Service and its users. You may stop using the Service at any time. Clauses which by their nature should survive termination will do so.

## Personal data

We process personal data in accordance with the Data Protection Act, 2019 and our [Privacy Policy](/privacy), which forms part of these Terms.

## Changes to these Terms

We may revise these Terms from time to time. Material changes will be published on this page, and where the law requires we will give you notice. Your continued use of the Service after the revised Terms take effect constitutes acceptance of them.

## Governing law and disputes

These Terms are governed by the laws of Kenya.

If a dispute arises, the parties will first try to resolve it in good faith through [written notice](/contact) and negotiation. Failing resolution within thirty (30) days, the courts of Kenya will have exclusive jurisdiction, without prejudice to any right you have to approach a statutory regulator or tribunal.

## General

- **Entire agreement.** These Terms, with the Privacy Policy, Cookie notice and any Seller Terms, are the entire agreement between you and EpicMKT on their subject matter.
- **Severability.** If any provision is held invalid or unenforceable, the remainder continues in full effect.
- **No waiver.** A failure or delay in enforcing a right is not a waiver of it.
- **Assignment.** You may not assign your rights under these Terms without our written consent. We may assign ours in connection with a reorganisation or transfer of the Service.
- **Notices.** We may give notice by publishing it on the Service or through the contact details you have provided.$q$,
         $q$["A directory, not a shop. EpicMKT helps you find and contact businesses. Your dealings are with the business.", "Free for visitors. Searching, browsing and contacting businesses costs you nothing.", "Kenyan law applies. These terms are governed by the laws of Kenya and your statutory rights are preserved."]$q$::jsonb, 'Seeded from the text that was on the page'
   where not exists (select 1 from public.legal_doc_versions v where v.key = 'terms' and v.locale = public.content_default_locale() and v.region = '' and v.reason = 'Seeded from the text that was on the page');

  insert into public.legal_doc_versions (key, locale, region, version, title, body, key_points, reason)
  select 'privacy', public.content_default_locale(), '', to_char(now() at time zone 'UTC', 'YYYY-MM-DD') || '.1', $q$Privacy Policy$q$,
         $q$## Who we are

This Privacy Policy explains how EpicMKT (“EpicMKT”, “we”, “us”) collects, uses, shares and protects personal data when you use our website and application (the “Service”).

EpicMKT is the **data controller** for the personal data described here for the purposes of the Data Protection Act, 2019 (the “Act”) and the regulations made under it. You can reach us at any time through the [contact page](/contact).

Business owners who apply to list a business are also given a separate Seller Privacy Notice at the point of application, which covers the additional information we collect from them.

## Personal data we collect

- **Search and usage data.** The terms you search for, filters you apply, pages and listings you view, and basic technical information your browser sends automatically, such as browser and device type.
- **Location.** Your approximate or precise location, only where you give permission in your browser, or the town you select manually.
- **Contact interactions.** A count of how often a business is called, messaged on WhatsApp or opened in directions. These counts are not linked to your name or telephone number.
- **Reports and messages.** If you report a listing or contact us, the reason, your message and any name, telephone number or email address you choose to give.
- **Business owner information.** Business details, telephone and WhatsApp numbers, photographs and links that sellers publish on a listing, which are visible to everyone.

We do not knowingly collect sensitive personal data from visitors, and you should not include it in a report or message.

## How and why we use it

We process personal data only for specified, lawful purposes:

- to operate the directory, rank results and show distances from you;
- to give business owners aggregate statistics about views and contacts;
- to review reports, prevent fraud and abuse, and keep listings accurate and safe;
- to respond to your enquiries and requests;
- to maintain, secure and improve the Service; and
- to comply with our legal obligations.

## Legal basis for processing

Under the Act we rely on the following lawful bases:

- **Consent**, for your location. You may withdraw consent at any time in your browser or device settings, without affecting the lawfulness of processing before withdrawal.
- **Legitimate interests**, in running, securing and improving the Service, where these are not overridden by your rights and freedoms.
- **Legal obligation**, where we must retain or disclose data to comply with the law.

## Who we share it with

We do not sell your personal data.

We share personal data only with:

- **Service providers** who host, secure and support the Service on our behalf, under written terms that require them to protect it and use it only on our instructions;
- **The public**, in the case of business details that sellers choose to publish;
- **Authorities and advisers**, where the law requires, to enforce our rights, or to protect people from harm.

When you tap Call, WhatsApp or Directions you leave EpicMKT. The telephone, WhatsApp or maps provider then handles your data under its own privacy terms.

## Transfers outside Kenya

Some of our service providers may process data on servers outside Kenya. Where this happens we ensure that appropriate safeguards are in place, or that another lawful ground applies, as required by the Act.

## How long we keep data

We keep personal data only for as long as necessary for the purposes above:

- search and usage records are kept in a form that is aggregated or de-identified where practicable;
- reports are kept until reviewed and for a reasonable period afterwards;
- listing details are removed after a seller closes a listing, unless the law requires us to retain them.

When data is no longer needed we delete it or anonymise it.

## Storage on your device

We store your theme and town preferences and cached pages on your device so the Service loads faster and works offline. You can clear them at any time. See our [Cookie notice](/cookies) for details.

Your Saved list, the products and services you keep to message shops about, is kept on this device only, until you remove it. It is never sent to us or to a shop unless you tap Send list on WhatsApp.

## Your rights

Under the Act you have the right to:

- be informed of how your personal data is used;
- access the personal data we hold about you;
- object to the processing of all or part of your personal data;
- request correction of data that is false, inaccurate or misleading;
- request deletion of data we no longer have a lawful reason to keep; and
- withdraw your consent where we rely on it.

To exercise a right, [contact us](/contact). We may ask you to verify your identity first, and we will respond within the period the law provides.

If you are not satisfied with our response you may lodge a complaint with the Office of the Data Protection Commissioner of Kenya at [odpc.go.ke](https://www.odpc.go.ke).

## Security and breaches

We use reasonable technical and organisational measures to protect personal data against loss, misuse, unauthorised access and disclosure. No online service is completely secure. If a breach affects your rights and freedoms we will notify the Data Commissioner and, where required, you, as the Act provides.

## Children

The Service is not directed at children and we do not knowingly collect their personal data. If you believe a child has given us personal data, please [contact us](/contact) and we will delete it.

## Changes to this policy

We may update this policy to reflect changes in our practices or the law. We will publish the revised policy on this page and, where required, tell you directly. Please read it together with our [Terms of Service](/terms).$q$,
         $q$["We never sell your data. Your personal data is not sold, rented or traded.", "Location is optional. We use it only if you allow it, and you can refuse and still use EpicMKT.", "You are in control. Access, correct, object to or delete your data at any time."]$q$::jsonb, 'Seeded from the text that was on the page'
   where not exists (select 1 from public.legal_doc_versions v where v.key = 'privacy' and v.locale = public.content_default_locale() and v.region = '' and v.reason = 'Seeded from the text that was on the page');

  insert into public.site_faqs (group_key, group_title, question, answer, link_to, link_label, sort, locale)
  select x.*, public.content_default_locale() from (values
    ($q$shoppers$q$, $q$For shoppers$q$, $q$How do I buy from a business?$q$, $q$Contact the business using the Call, WhatsApp or Directions buttons on its listing. You agree the order, price and payment directly with them.$q$, null, null, 10),
    ($q$shoppers$q$, $q$For shoppers$q$, $q$How do I contact a business?$q$, $q$Each listing has Call, WhatsApp and Directions buttons. Tap one to phone the business, message it on WhatsApp or open the route in your maps app.$q$, null, null, 20),
    ($q$shoppers$q$, $q$For shoppers$q$, $q$What does Featured mean?$q$, $q$Featured businesses are on the Premium plan. They carry a Featured badge and are shown first in results.$q$, null, null, 30),
    ($q$shoppers$q$, $q$For shoppers$q$, $q$What does Verified mean?$q$, $q$A Verified badge shows a business whose details have been checked by EpicMKT.$q$, null, null, 40),
    ($q$shoppers$q$, $q$For shoppers$q$, $q$Why does a business show as Closed?$q$, $q$Open or Closed is based on the opening hours the business has set, in East Africa Time. Hours can change, so call ahead if you are unsure.$q$, null, null, 50),
    ($q$shoppers$q$, $q$For shoppers$q$, $q$Is EpicMKT free to use?$q$, $q$Yes. Searching and contacting businesses costs you nothing.$q$, null, null, 60),
    ($q$businesses$q$, $q$For businesses$q$, $q$How can my business be listed?$q$, $q$Choose Become a seller in the menu. Businesses pay a monthly fee for a Standard or Premium listing.$q$, $q$/seller-guide$q$, $q$Read the seller guide$q$, 70),
    ($q$businesses$q$, $q$For businesses$q$, $q$What do I need to apply?$q$, $q$Your National ID, Maisha Card or passport, your Single Business Permit and a photo of your signboard or shop front. If your business is registered, also your KRA PIN and registration certificate. Some types of business are asked for one more document.$q$, $q$/seller-guide$q$, $q$See the full list$q$, 80),
    ($q$businesses$q$, $q$For businesses$q$, $q$How long does applying take?$q$, $q$About 5 minutes. Your draft is saved on this device, so you can leave and pick it up later.$q$, $q$/become-a-seller$q$, $q$Start your application$q$, 90),
    ($q$pricing$q$, $q$Pricing and payment$q$, $q$Does EpicMKT take a cut of my sales?$q$, $q$No. You pay a flat monthly fee for your plan and every sale stays with you.$q$, null, null, 100),
    ($q$pricing$q$, $q$Pricing and payment$q$, $q$Why does the price depend on my type of business?$q$, $q$Each type of business has its own monthly price. The prices above start at the lowest, and your exact price is shown before you send your application. For the full list, ask for the plans PDF.$q$, null, null, 110),
    ($q$pricing$q$, $q$Pricing and payment$q$, $q$When do I pay?$q$, $q$Applying is free. You pay only after we approve your application, and your listing goes live once your first payment is confirmed.$q$, null, null, 120),
    ($q$pricing$q$, $q$Pricing and payment$q$, $q$How do I pay?$q$, $q$By M-Pesa Paybill. Use the reference in your approval message as the account number. Once you are live, use your Seller ID to renew.$q$, null, null, 130),
    ($q$pricing$q$, $q$Pricing and payment$q$, $q$Can I pay for more than one month?$q$, $q$Yes. You can pay several months ahead, and any amount left over is kept as credit towards your next payment.$q$, null, null, 140),
    ($q$pricing$q$, $q$Pricing and payment$q$, $q$What if I pay late?$q$, $q$There is a short grace period after your paid date. If you have not renewed by then, your listing may be taken down until you pay.$q$, null, null, 150),
    ($q$pricing$q$, $q$Pricing and payment$q$, $q$Can I change my plan later?$q$, $q$Yes. You can upgrade from Standard to Premium from the Subscription page in your seller dashboard.$q$, null, null, 160),
    ($q$pricing$q$, $q$Pricing and payment$q$, $q$How do I get the plans PDF?$q$, $q$Contact EpicMKT support and we will send it to you. It lists the plans and prices for every type of business.$q$, null, null, 170),
    ($q$safety$q$, $q$Safety and reports$q$, $q$How do I report a problem with a listing?$q$, $q$Open the listing and choose Report a problem. Pick a reason, add details if you like, and send it.$q$, $q$/report-a-problem$q$, $q$More about reporting$q$, 180),
    ($q$safety$q$, $q$Safety and reports$q$, $q$What happens after I report something?$q$, $q$We review reports in good faith. We may correct, suspend or remove a listing, but we are not obliged to act on every report.$q$, $q$/terms$q$, $q$Read the Terms of Service$q$, 190),
    ($q$safety$q$, $q$Safety and reports$q$, $q$Does EpicMKT take orders or handle payments?$q$, $q$No. You agree the order, price and payment directly with the business. EpicMKT does not take orders or handle payments between businesses and customers.$q$, null, null, 200),
    ($q$safety$q$, $q$Safety and reports$q$, $q$What if someone asks me to pay on behalf of EpicMKT?$q$, $q$EpicMKT will never ask you for money on behalf of a business. If someone claiming to represent EpicMKT asks you to pay for a purchase, do not pay and report it to us.$q$, $q$/contact$q$, $q$Contact EpicMKT$q$, 210)
  ) as x(group_key, group_title, question, answer, link_to, link_label, sort)
  where not exists (select 1 from public.site_faqs);


-- The published FAQ set for a locale and region: the first tier that has any published question wins as a whole set (never a mix of
-- languages): requested locale + region, requested locale, default locale + region, default locale.
create or replace function public.site_faqs_current(p_locale text default null, p_region text default '') returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  v_loc text := lower(coalesce(p_locale, ''));
  v_reg text := upper(coalesce(p_region, ''));
  v_def text := public.content_default_locale();
  t record;
  v_out jsonb;
begin
  for t in
    select * from (values (1, v_loc, v_reg, 'exact'), (2, v_loc, '', case when v_reg = '' then 'exact' else 'locale' end), (3, v_def, v_reg, 'default'), (4, v_def, '', 'default')) as x(n, loc, reg, how)
     where x.loc <> '' and (x.reg <> '' or x.n in (2, 4)) order by x.n
  loop
    select jsonb_build_object('locale', t.loc, 'region', t.reg, 'match', t.how, 'groups', coalesce(jsonb_agg(g.grp order by g.first_sort), '[]'::jsonb))
      into v_out
      from (
        select min(f.sort) as first_sort,
               jsonb_build_object('id', f.group_key, 'title', min(f.group_title),
                 'items', jsonb_agg(jsonb_build_object('id', f.id, 'q', f.question, 'a', f.answer,
                           'link', case when f.link_to is null then null else jsonb_build_object('to', f.link_to, 'label', f.link_label) end) order by f.sort, f.id)) as grp
          from public.site_faqs f where f.locale = t.loc and f.region = t.reg and f.published group by f.group_key
      ) g;
    if jsonb_array_length(v_out -> 'groups') > 0 then return v_out; end if;
  end loop;
  return null;
end $$;
grant execute on function public.site_faqs_current(text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- Admin: owner only, every change audited with a reason
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.content_guard(p_reason text) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.has_role(array['owner']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v is null or char_length(v) < 5 then raise exception 'reason_required'; end if;
  return v;
end $$;
revoke all on function public.content_guard(text) from public, anon;
grant execute on function public.content_guard(text) to authenticated, service_role;

create or replace function public.content_check_locale(p_locale text, p_region text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.site_config c where c.key = 'content' and c.value -> 'locales' ? p_locale) then raise exception 'unknown_locale'; end if;
  if p_region is null or not (p_region = '' or p_region ~ '^[A-Z]{2}$') then raise exception 'bad_region'; end if;
end $$;

create or replace function public.admin_content_config() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(array['owner']) then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select c.value from public.site_config c where c.key = 'content'), '{"defaultLocale":"en","locales":["en"]}'::jsonb);
end $$;

create or replace function public.admin_legal_list(p_key text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(array['owner']) then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'key', v.key, 'locale', v.locale, 'region', v.region, 'version', v.version, 'title', v.title,
                                                      'chars', char_length(v.body), 'reason', v.reason, 'published_at', v.published_at) order by v.key, v.locale, v.region, v.seq desc)
                     from public.legal_doc_versions v where p_key is null or v.key = p_key), '[]'::jsonb);
end $$;

create or replace function public.admin_legal_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.legal_doc_versions;
begin
  if not public.has_role(array['owner']) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into r from public.legal_doc_versions where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return to_jsonb(r);
end $$;

-- Saves a NEW version. The version label is the UTC date and a counter ("2026-11-29.2"). Nothing published is ever overwritten.
create or replace function public.admin_legal_save(p_key text, p_locale text, p_region text, p_title text, p_body text, p_key_points jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := public.content_guard(p_reason);
  v_region text := upper(coalesce(p_region, ''));
  v_points jsonb := coalesce(p_key_points, '[]'::jsonb);
  v_last public.legal_doc_versions;
  v_n integer;
  v_id uuid;
  v_version text;
begin
  if p_key not in ('terms', 'privacy') then raise exception 'bad_key'; end if;
  perform public.content_check_locale(lower(coalesce(p_locale, '')), v_region);
  if jsonb_typeof(v_points) <> 'array' or jsonb_array_length(v_points) > 10
     or exists (select 1 from jsonb_array_elements(v_points) e where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') not between 1 and 300) then
    raise exception 'bad_key_points';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 or char_length(coalesce(p_body, '')) < 20 then raise exception 'too_short'; end if;
  select * into v_last from public.legal_doc_versions v where v.key = p_key and v.locale = lower(p_locale) and v.region = v_region order by v.seq desc limit 1;
  if found and v_last.title = btrim(p_title) and v_last.body = p_body and v_last.key_points = v_points then raise exception 'no_change'; end if;
  select count(*) + 1 into v_n from public.legal_doc_versions v
   where v.key = p_key and v.locale = lower(p_locale) and v.region = v_region and v.version like to_char(now() at time zone 'UTC', 'YYYY-MM-DD') || '.%';
  v_version := to_char(now() at time zone 'UTC', 'YYYY-MM-DD') || '.' || v_n;
  insert into public.legal_doc_versions (key, locale, region, version, title, body, key_points, reason, created_by)
  values (p_key, lower(p_locale), v_region, v_version, btrim(p_title), p_body, v_points, v_reason, auth.uid()) returning id into v_id;
  perform public.admin_audit_action('legal.save', 'legal_doc', v_id::text, case when v_last.id is null then null else jsonb_build_object('version', v_last.version) end,
    jsonb_build_object('key', p_key, 'locale', lower(p_locale), 'region', v_region, 'version', v_version), v_reason, null);
  return jsonb_build_object('id', v_id, 'version', v_version);
end $$;

create or replace function public.admin_faqs_list(p_locale text default null, p_region text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(array['owner']) then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(f) - 'updated_by' order by f.locale, f.region, f.sort, f.id) from public.site_faqs f
                    where (p_locale is null or f.locale = p_locale) and (p_region is null or f.region = p_region)), '[]'::jsonb);
end $$;

create or replace function public.admin_faq_save(p_id uuid, p_locale text, p_region text, p_group_key text, p_group_title text, p_question text, p_answer text,
                                                 p_link_to text, p_link_label text, p_published boolean, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := public.content_guard(p_reason);
  v_region text := upper(coalesce(p_region, ''));
  v_old public.site_faqs;
  v_id uuid;
  v_to text := nullif(btrim(coalesce(p_link_to, '')), '');
  v_label text := nullif(btrim(coalesce(p_link_label, '')), '');
begin
  perform public.content_check_locale(lower(coalesce(p_locale, '')), v_region);
  if (v_to is null) <> (v_label is null) then raise exception 'link_needs_both'; end if;
  if p_id is null then
    insert into public.site_faqs (locale, region, group_key, group_title, question, answer, link_to, link_label, published, sort, updated_by)
    values (lower(p_locale), v_region, p_group_key, btrim(p_group_title), btrim(p_question), btrim(p_answer), v_to, v_label, coalesce(p_published, true),
            coalesce((select max(f.sort) from public.site_faqs f where f.locale = lower(p_locale) and f.region = v_region), 0) + 10, auth.uid())
    returning id into v_id;
    perform public.admin_audit_action('faq.create', 'site_faq', v_id::text, null, jsonb_build_object('question', btrim(p_question), 'locale', lower(p_locale)), v_reason, null);
  else
    select * into v_old from public.site_faqs where id = p_id for update;
    if not found then raise exception 'not_found'; end if;
    update public.site_faqs set locale = lower(p_locale), region = v_region, group_key = p_group_key, group_title = btrim(p_group_title), question = btrim(p_question),
           answer = btrim(p_answer), link_to = v_to, link_label = v_label, published = coalesce(p_published, true), updated_by = auth.uid(), updated_at = now() where id = p_id;
    v_id := p_id;
    perform public.admin_audit_action('faq.update', 'site_faq', v_id::text, jsonb_build_object('question', v_old.question, 'published', v_old.published),
      jsonb_build_object('question', btrim(p_question), 'published', coalesce(p_published, true)), v_reason, null);
  end if;
  return v_id;
end $$;

-- p_ids is the new order of one locale and region's questions (all of them), first to last.
create or replace function public.admin_faq_reorder(p_ids uuid[], p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := public.content_guard(p_reason);
  v_sets integer;
begin
  if p_ids is null or cardinality(p_ids) = 0 then raise exception 'nothing_to_order'; end if;
  select count(*) into v_sets from (select distinct f.locale, f.region from public.site_faqs f where f.id = any (p_ids)) s;
  if v_sets <> 1 or (select count(*) from public.site_faqs f where f.id = any (p_ids)) <> cardinality(p_ids) then raise exception 'mixed_or_missing'; end if;
  update public.site_faqs f set sort = o.n * 10, updated_by = auth.uid(), updated_at = now() from unnest(p_ids) with ordinality as o(id, n) where f.id = o.id;
  perform public.admin_audit_action('faq.reorder', 'site_faq', p_ids[1]::text, null, jsonb_build_object('count', cardinality(p_ids)), v_reason, null);
end $$;

create or replace function public.admin_faq_delete(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := public.content_guard(p_reason);
  v_old public.site_faqs;
begin
  delete from public.site_faqs where id = p_id returning * into v_old;
  if not found then raise exception 'not_found'; end if;
  perform public.admin_audit_action('faq.delete', 'site_faq', p_id::text, jsonb_build_object('question', v_old.question, 'locale', v_old.locale), null, v_reason, null);
end $$;

-- Support contacts. Phones are international (E.164, "+" and 7 to 15 digits). Opening hours name their own time zone.
create or replace function public.support_config_clean(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb := coalesce(p, '{}'::jsonb);
  k text;
  ch jsonb;
  d jsonb;
  out_channels jsonb := '[]'::jsonb;
  out_days jsonb := '[]'::jsonb;
  oh jsonb;
  s text;
begin
  if jsonb_typeof(v) <> 'object' then raise exception 'invalid_support:root'; end if;
  foreach k in array array['phone', 'whatsapp'] loop
    s := nullif(btrim(coalesce(v ->> k, '')), '');
    if s is not null and s !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'invalid_support:%', k; end if;
  end loop;
  s := nullif(btrim(coalesce(v ->> 'email', '')), '');
  if s is not null and s !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'invalid_support:email'; end if;
  if char_length(coalesce(v ->> 'hours', '')) > 200 then raise exception 'invalid_support:hours'; end if;

  if v ? 'channels' then
    if jsonb_typeof(v -> 'channels') <> 'array' or jsonb_array_length(v -> 'channels') > 10 then raise exception 'invalid_support:channels'; end if;
    for ch in select * from jsonb_array_elements(v -> 'channels') loop
      if jsonb_typeof(ch) <> 'object' or ch ->> 'kind' not in ('phone', 'whatsapp', 'sms', 'email', 'telegram', 'link') then raise exception 'invalid_support:channel_kind'; end if;
      s := btrim(coalesce(ch ->> 'value', ''));
      if (ch ->> 'kind' in ('phone', 'whatsapp', 'sms') and s !~ '^\+[1-9][0-9]{6,14}$')
         or (ch ->> 'kind' = 'email' and s !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$')
         or (ch ->> 'kind' = 'link' and s !~ '^https://[^ ]+$')
         or (ch ->> 'kind' = 'telegram' and s !~ '^@?[A-Za-z0-9_]{4,32}$') then
        raise exception 'invalid_support:channel_value';
      end if;
      if char_length(coalesce(ch ->> 'label', '')) > 60 then raise exception 'invalid_support:channel_label'; end if;
      out_channels := out_channels || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('kind', ch ->> 'kind', 'value', s, 'label', nullif(btrim(coalesce(ch ->> 'label', '')), ''))));
    end loop;
  end if;

  if v ? 'openingHours' and jsonb_typeof(v -> 'openingHours') <> 'null' then
    oh := v -> 'openingHours';
    if jsonb_typeof(oh) <> 'object' or not exists (select 1 from pg_timezone_names z where z.name = oh ->> 'timeZone') then raise exception 'invalid_support:time_zone'; end if;
    if jsonb_typeof(oh -> 'days') <> 'array' or jsonb_array_length(oh -> 'days') > 14 then raise exception 'invalid_support:hours_days'; end if;
    for d in select * from jsonb_array_elements(oh -> 'days') loop
      if jsonb_typeof(d -> 'days') <> 'array' or jsonb_array_length(d -> 'days') = 0
         or exists (select 1 from jsonb_array_elements_text(d -> 'days') x where x !~ '^[0-6]$')
         or coalesce(d ->> 'open', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(d ->> 'close', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or (d ->> 'open') >= (d ->> 'close') then
        raise exception 'invalid_support:hours_days';
      end if;
      out_days := out_days || jsonb_build_array(jsonb_build_object('days', d -> 'days', 'open', d ->> 'open', 'close', d ->> 'close'));
    end loop;
    oh := jsonb_build_object('timeZone', oh ->> 'timeZone', 'days', out_days);
  else
    oh := null;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'phone', coalesce(nullif(btrim(coalesce(v ->> 'phone', '')), ''), ''), 'whatsapp', coalesce(nullif(btrim(coalesce(v ->> 'whatsapp', '')), ''), ''),
    'email', coalesce(nullif(btrim(coalesce(v ->> 'email', '')), ''), ''), 'hours', coalesce(btrim(coalesce(v ->> 'hours', '')), ''),
    'channels', out_channels, 'openingHours', oh));
end $$;

create or replace function public.admin_support_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(array['owner']) then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select c.value from public.site_config c where c.key = 'support'), '{}'::jsonb);
end $$;

create or replace function public.admin_support_save(p_value jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := public.content_guard(p_reason);
  v_new jsonb := public.support_config_clean(p_value);
  v_old jsonb;
begin
  select c.value into v_old from public.site_config c where c.key = 'support';
  insert into public.site_config (key, value, updated_by) values ('support', v_new, auth.uid())
  on conflict (key) do update set value = excluded.value, version = public.site_config.version + 1, updated_by = auth.uid(), updated_at = now();
  perform public.admin_audit_action('support.save', 'site_config', 'support', v_old, v_new, v_reason, null);
  return v_new;
end $$;

revoke all on function public.admin_content_config(), public.admin_legal_list(text), public.admin_legal_get(uuid), public.admin_faqs_list(text, text),
  public.admin_faq_reorder(uuid[], text), public.admin_faq_delete(uuid, text), public.admin_support_get(), public.admin_support_save(jsonb, text),
  public.support_config_clean(jsonb), public.content_check_locale(text, text) from public, anon;
revoke all on function public.admin_legal_save(text, text, text, text, text, jsonb, text) from public, anon;
revoke all on function public.admin_faq_save(uuid, text, text, text, text, text, text, text, text, boolean, text) from public, anon;
grant execute on function public.admin_content_config(), public.admin_legal_list(text), public.admin_legal_get(uuid), public.admin_faqs_list(text, text),
  public.admin_faq_reorder(uuid[], text), public.admin_faq_delete(uuid, text), public.admin_support_get(), public.admin_support_save(jsonb, text) to authenticated, service_role;
grant execute on function public.admin_legal_save(text, text, text, text, text, jsonb, text) to authenticated, service_role;
grant execute on function public.admin_faq_save(uuid, text, text, text, text, text, text, text, text, boolean, text) to authenticated, service_role;
