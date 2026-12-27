import { PostgrestClient } from "@supabase/postgrest-js";

const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = new PostgrestClient(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1`, {
  headers: { apikey: key, Authorization: `Bearer ${key}` }
});
