-- 0204_global_legal_documents.sql
-- The live Terms and Privacy pages read the newest row of legal_doc_versions, which migration 0172 seeded with the Kenya-only text.
-- This publishes global versions as NEW versions (old ones are kept, as the immutability trigger requires). The sync trigger also
-- moves legal_docs, which the seller application form reads, to the new version.
-- Drafted wording: not legal advice, to be reviewed by a lawyer. Governing law stays Kenya, with local mandatory rights preserved.
-- Re-runnable: each insert is skipped if its version already exists.
-- Rollback: save the earlier version again from Admin > Content (a new version), never edit or delete rows.

insert into public.legal_doc_versions (key, locale, region, version, title, body, key_points, reason)
select 'terms', public.content_default_locale(), '', '2026-12-global.1', $q$Terms of Service$q$,
       $q$## Acceptance of these terms

These Terms of Service (the “Terms”) form a binding agreement between you and EpicMKT (“EpicMKT”, “we”, “us”) and govern your access to and use of the EpicMKT website, web application and related services (the “Service”).

By accessing or using the Service you confirm that you have read, understood and agree to be bound by these Terms and by our [Privacy Policy](/privacy) and [Cookie notice](/cookies). If you do not agree, you must stop using the Service.

You must be at least 18 years old, or have the consent of a parent or guardian, to use the Service. If you use the Service on behalf of a business, you confirm that you have authority to bind that business to these Terms.

## The Service

EpicMKT is an online directory that helps people discover local businesses anywhere in the world and contact them by telephone, WhatsApp or by following directions. We provide the platform on which businesses publish their details; we do not own, operate, supply or control the businesses listed.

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

Misuse of the Service may constitute an offence under the computer-misuse and cybercrime laws that apply, and we may report it to the authorities.

## Listing information

Business names, descriptions, prices, offers, photographs, availability and opening hours are supplied by the businesses themselves. We take reasonable steps to keep the directory accurate but we do not warrant that any listing is complete, current or correct.

Opening status is calculated from the hours a business has set, in the local time of the business where it is known. Prices and stock can change without notice, so please confirm anything important with the business directly.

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

The EpicMKT name, logo, design, software and the compilation of the directory are owned by or licensed to EpicMKT and protected by copyright, trade mark and other laws. We grant you a limited, revocable, non-exclusive, non-transferable licence to use the Service for its intended purpose.

Content published by businesses remains theirs. By publishing it on EpicMKT, a business grants us a non-exclusive, royalty-free licence to host, display, reproduce and promote it in connection with the Service.

## Third-party services and links

The Service relies on and links to services we do not control, including telephone and WhatsApp, map and navigation applications and OpenStreetMap. Your use of them is governed by their own terms and privacy policies, and we are not responsible for their content or practices.

## Disclaimer of warranties

To the fullest extent permitted by law, the Service is provided “as is” and “as available”, without warranties of any kind, whether express or implied, including warranties of accuracy, fitness for a particular purpose and non-infringement.

We do not warrant the quality, safety, legality or availability of any goods or services offered by a listed business, or the conduct of any business or user.

## Limitation of liability

To the fullest extent permitted by law, EpicMKT and its directors, officers, employees and agents will not be liable for any indirect, incidental, special or consequential loss, or for loss of profit, revenue, data or goodwill, arising out of or in connection with the Service, your dealings with any business, or your reliance on any listing.

Where liability cannot be excluded, our total aggregate liability to you for all claims arising from the Service will not exceed the amount, if any, you paid to EpicMKT in the twelve months before the claim arose.

Nothing in these Terms excludes or limits liability for death or personal injury caused by negligence, for fraud, or any liability or right that cannot lawfully be excluded or limited, including your statutory consumer rights under the law of your country.

## Indemnity

You agree to indemnify and hold harmless EpicMKT from claims, losses and reasonable costs, including legal fees, arising from your breach of these Terms, your unlawful use of the Service, or content you publish that infringes the rights of another person.

## Suspension and termination

We may suspend or terminate your access to the Service, or remove your content, at any time and without notice if we reasonably believe you have breached these Terms or the law, or to protect the Service and its users. You may stop using the Service at any time. Clauses which by their nature should survive termination will do so.

## Personal data

We process personal data in accordance with the data-protection laws that apply to it, including, where they apply, the Kenya Data Protection Act, 2019 and the EU and UK GDPR, and in line with our [Privacy Policy](/privacy), which forms part of these Terms.

## Changes to these Terms

We may revise these Terms from time to time. Material changes will be published on this page, and where the law requires we will give you notice. Your continued use of the Service after the revised Terms take effect constitutes acceptance of them.

## Governing law and disputes

These Terms, and any dispute arising out of them or the Service, are governed by the laws of Kenya, where EpicMKT is established, without regard to conflict-of-law rules.

**Your local rights.** If you use the Service as a consumer, nothing in these Terms removes the mandatory consumer-protection or data-protection rights you have under the law of the country where you live, or your right to bring a claim in the courts of that country where the law gives you that right.

If a dispute arises, the parties will first try to resolve it in good faith through [written notice](/contact) and negotiation. Failing resolution within thirty (30) days, the courts of Kenya will have jurisdiction, without prejudice to the local rights described above and to any right you have to approach a statutory regulator, ombudsman or tribunal in your own country.

## General

- **Entire agreement.** These Terms, with the Privacy Policy, Cookie notice and any Seller Terms, are the entire agreement between you and EpicMKT on their subject matter.
- **Severability.** If any provision is held invalid or unenforceable, the remainder continues in full effect.
- **No waiver.** A failure or delay in enforcing a right is not a waiver of it.
- **Assignment.** You may not assign your rights under these Terms without our written consent. We may assign ours in connection with a reorganisation or transfer of the Service.
- **Notices.** We may give notice by publishing it on the Service or through the contact details you have provided.$q$,
       $q$["A directory, not a shop. EpicMKT helps you find and contact businesses. Your dealings are with the business.", "Free for visitors. Searching, browsing and contacting businesses costs you nothing.", "Your local rights stay. These terms are governed by the laws of Kenya, where EpicMKT is based, but the consumer and data-protection rights your own country gives you cannot be taken away."]$q$::jsonb, 'Made global: local consumer rights, GDPR-style rights, transfers and complaint authorities'
 where not exists (select 1 from public.legal_doc_versions v where v.key = 'terms' and v.locale = public.content_default_locale() and v.region = '' and v.version = '2026-12-global.1');

insert into public.legal_doc_versions (key, locale, region, version, title, body, key_points, reason)
select 'privacy', public.content_default_locale(), '', '2026-12-global.1', $q$Privacy Policy$q$,
       $q$## Who we are

This Privacy Policy explains how EpicMKT (“EpicMKT”, “we”, “us”) collects, uses, shares and protects personal data when you use our website and application (the “Service”). EpicMKT serves people worldwide and is based in Kenya.

EpicMKT is the **data controller** for the personal data described here under the data-protection laws that apply to it, which may include the Kenya Data Protection Act, 2019, the EU and UK General Data Protection Regulation (“GDPR”), and US state privacy laws such as the California Consumer Privacy Act (together, “Data Protection Law”). You can reach us at any time through the [contact page](/contact).

Business owners who apply to list a business are also given a separate Seller Privacy Notice at the point of application, which covers the additional information we collect from them.

## Personal data we collect

- **Search and usage data.** The terms you search for, filters you apply, pages and listings you view, and basic technical information your browser sends automatically, such as browser and device type and IP address.
- **Location.** Your approximate or precise location, only where you give permission in your browser, or the place you type or pin on the map.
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

We do not make decisions about you that have legal or similarly significant effects by purely automated means.

## Legal basis for processing

Where Data Protection Law requires a lawful basis (for example under the GDPR), we rely on the following:

- **Consent**, for your location. You may withdraw consent at any time in your browser or device settings, without affecting the lawfulness of processing before withdrawal.
- **Legitimate interests**, in running, securing and improving the Service and preventing abuse, where these are not overridden by your rights and freedoms.
- **Legal obligation**, where we must retain or disclose data to comply with the law.
- **Contract**, where we need the data to provide a service you asked for, such as a seller’s listing.

## Who we share it with

We do not sell your personal data, and we do not share it for cross-context behavioural advertising.

We share personal data only with:

- **Service providers** who host, secure and support the Service on our behalf, under written terms that require them to protect it and use it only on our instructions. These include providers of hosting and database services, image storage, text-message and email delivery, bot protection, rate limiting, and place search and maps (including OpenStreetMap-based services and Mapbox, which receive the place name or coordinates you search for);
- **The public**, in the case of business details that sellers choose to publish;
- **Authorities and advisers**, where the law requires, to enforce our rights, or to protect people from harm.

When you tap Call, WhatsApp or Directions you leave EpicMKT. The telephone, WhatsApp or maps provider then handles your data under its own privacy terms.

## International transfers

EpicMKT serves people worldwide, and our service providers may process data in countries other than your own, including Kenya and the countries where our hosting providers operate. Where Data Protection Law restricts such transfers, for example from the European Economic Area or the United Kingdom, we rely on appropriate safeguards such as an adequacy decision, standard contractual clauses or another lawful transfer mechanism. [Contact us](/contact) if you would like more information about the safeguards we use.

## How long we keep data

We keep personal data only for as long as necessary for the purposes above:

- search and usage records are kept in a form that is aggregated or de-identified where practicable;
- reports are kept until reviewed and for a reasonable period afterwards;
- listing details are removed after a seller closes a listing, unless the law requires us to retain them.

When data is no longer needed we delete it or anonymise it.

## Storage on your device

We store your theme and place preferences and cached pages on your device so the Service loads faster and works offline. You can clear them at any time. See our [Cookie notice](/cookies) for details.

Your Saved list, the products and services you keep to message shops about, is kept on this device only, until you remove it. It is never sent to us or to a shop unless you tap Send list on WhatsApp.

## Your rights

Depending on where you live, Data Protection Law gives you some or all of these rights:

- be informed of how your personal data is used;
- access the personal data we hold about you, and receive a copy;
- object to the processing of all or part of your personal data;
- request correction of data that is false, inaccurate or misleading;
- request deletion of data we no longer have a lawful reason to keep;
- request that we restrict how we use your data;
- receive your data in a portable format (data portability);
- withdraw your consent at any time where we rely on it, without affecting earlier processing; and
- opt out of the sale or sharing of your personal data. We do not sell it or share it for advertising.

We will not treat you differently for exercising these rights.

To exercise a right, [contact us](/contact). We may ask you to verify your identity first, and we will respond within the period the law provides.

If you are not satisfied with our response you may lodge a complaint with the data-protection authority in the country where you live or work (in the EU, your national supervisory authority; in the UK, the Information Commissioner’s Office), or with the Office of the Data Protection Commissioner of Kenya at [odpc.go.ke](https://www.odpc.go.ke). We would appreciate the chance to address your concern first.

## Security and breaches

We use reasonable technical and organisational measures to protect personal data against loss, misuse, unauthorised access and disclosure. No online service is completely secure. If a breach affects your rights and freedoms we will notify the relevant data-protection authorities and, where required, you, as Data Protection Law provides.

## Children

The Service is not directed at children and we do not knowingly collect their personal data. If you believe a child has given us personal data, please [contact us](/contact) and we will delete it.

## Changes to this policy

We may update this policy to reflect changes in our practices or the law. We will publish the revised policy on this page and, where required, tell you directly. Please read it together with our [Terms of Service](/terms).$q$,
       $q$["We never sell your data. Your personal data is not sold, rented or traded.", "Location is optional. We use it only if you allow it, and you can refuse and still use EpicMKT.", "You are in control. Access, correct, object to or delete your data at any time, wherever you live."]$q$::jsonb, 'Made global: local consumer rights, GDPR-style rights, transfers and complaint authorities'
 where not exists (select 1 from public.legal_doc_versions v where v.key = 'privacy' and v.locale = public.content_default_locale() and v.region = '' and v.version = '2026-12-global.1');
