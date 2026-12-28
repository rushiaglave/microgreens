import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// null when the keys are missing, so the site can show a clear message instead of crashing.
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;

export const SUPABASE_MISSING_MESSAGE =
  'Supabase is not connected. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see docs/ADMIN_SETUP.md).';
