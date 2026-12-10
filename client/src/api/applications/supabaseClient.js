import { createClient } from '@supabase/supabase-js';
import { guardedFetch } from '../schemaGuard.js';

// guardedFetch keeps every page working if the database has not got the currency columns yet (it falls back to single-currency, KES).
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: guardedFetch } },
);
