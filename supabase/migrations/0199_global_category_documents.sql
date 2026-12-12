-- 0199_global_category_documents.sql
-- Category documents named Kenyan regulators (PPB, KMPDC, PCPB, KVB, EPRA, NTSA, TRA, PSRA, KEBS, "county ..."). The form is now
-- global, so the same documents are described by what they are. Only the label, reason and condition text change: the keys stay,
-- so documents already uploaded keep working. Matches on the old label, so a label an admin has already edited is left alone.
-- Safe to run more than once.

create temporary table _doc_text(old_label text, new_label text, new_why text, new_cond text) on commit drop;
insert into _doc_text values
  ('KEBS mark certificate', 'Product quality mark certificate', 'Confirms the quality or standards mark you display.', 'My water or containers carry a quality or standards mark'),
  ('EPRA LPG licence', 'LPG retail licence', 'LPG retail needs a licence from your energy regulator.', NULL),
  ('PPB premises licence', 'Pharmacy premises licence', 'Pharmacies must hold a licence from the national pharmacy regulator.', NULL),
  ('KMPDC facility licence', 'Health facility licence', 'Health facilities must be licensed by the health authority.', NULL),
  ('PCPB licence', 'Agrochemical sales licence', 'Agrochemical sellers must be licensed by the pesticide regulator.', NULL),
  ('Kenya Veterinary Board registration', 'Veterinary registration', 'Veterinary sellers and services must be registered with the veterinary regulator.', NULL),
  ('County environment or water permit', 'Local environment or water permit', NULL, NULL),
  ('County public health certificate', 'Local public health certificate', NULL, NULL),
  ('County liquor licence', 'Liquor licence', 'Selling alcohol needs a liquor licence from your local authority.', NULL),
  ('Tourism Regulatory Authority licence', 'Tourism or accommodation licence', 'Hotels and lodges need a tourism licence.', NULL),
  ('Estate Agents Registration Board certificate', 'Estate agent registration certificate', 'Agents need to be registered with their regulator.', NULL),
  ('NTSA licence for the service', 'Transport operator licence', 'Public service and goods vehicles need a transport licence.', NULL),
  ('EPRA solar licence', 'Solar installer licence', 'Solar installation needs a licence or certification.', NULL),
  ('Private Security Regulatory Authority licence', 'Security services licence', 'Monitoring and guard services need a security licence.', NULL),
  ('Proof of agent or till authorisation', 'Proof of agent or payment-point authorisation', NULL, NULL);

update public.categories c
   set extra_docs = (
         select coalesce(jsonb_agg(
                  case when t.old_label is null then d.doc
                       else d.doc
                            || jsonb_build_object('label', t.new_label)
                            || case when t.new_why  is not null then jsonb_build_object('why', t.new_why) else '{}'::jsonb end
                            || case when t.new_cond is not null and d.doc ? 'condition' then jsonb_build_object('condition', t.new_cond) else '{}'::jsonb end
                  end order by d.ord), '[]'::jsonb)
           from jsonb_array_elements(c.extra_docs) with ordinality as d(doc, ord)
           left join _doc_text t on t.old_label = d.doc->>'label'
       ),
       updated_at = now()
 where exists (
         select 1 from jsonb_array_elements(c.extra_docs) e where e->>'label' in (select old_label from _doc_text)
       );
