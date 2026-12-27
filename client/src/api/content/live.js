import { supabase } from "../applications/lazySupabase.js";

// Both functions are public reads that fall back: requested language and region -> default language -> nothing (null).
export async function getLegalDoc({ key, locale = "", region = "" }) {
  const { data, error } = await supabase.rpc("legal_doc_current", { p_key: key, p_locale: locale || null, p_region: region || "" });
  if (error) throw error;
  return data ?? null;
}

export async function getSiteFaqs({ locale = "", region = "" } = {}) {
  const { data, error } = await supabase.rpc("site_faqs_current", { p_locale: locale || null, p_region: region || "" });
  if (error) throw error;
  return data ?? null;
}
