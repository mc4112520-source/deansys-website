import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

/**
 * Validates if the user has configured live Supabase connection credentials
 */
export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.startsWith('https://') &&
  !supabaseUrl.includes('your-project-ref') &&
  !supabaseAnonKey.includes('your-anon-public-key') &&
  !supabaseAnonKey.includes('PASTE_PUBLISHABLE_KEY_HERE') &&
  supabaseAnonKey.trim().length > 20
);

if (!isSupabaseConfigured && typeof window !== 'undefined') {
  console.info(
    '[DEANSYS Backend] Supabase publishable key is currently a placeholder. Set VITE_SUPABASE_ANON_KEY in your local .env file to enable live submissions.'
  );
}

// Fallback placeholder URL if live credentials are not yet set
const fallbackUrl = 'https://placeholder-deansys.supabase.co';
const fallbackKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.placeholder';

/**
 * Authenticated Supabase client for Owner Admin Panel sessions
 */
export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? supabaseUrl : fallbackUrl,
  isSupabaseConfigured ? supabaseAnonKey : fallbackKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    }
  }
);

/**
 * Dedicated anonymous-only Supabase client for public website reads & enquiry submissions.
 * - Never reads or sends persisted admin Auth JWTs so public operations always
 *   execute strictly under the `anon` role, even if an owner is logged into /admin
 *   in the same browser.
 * - Uses `cache: 'no-store'` on fetch so every page refresh on any device
 *   retrieves the latest live active catalog items from Supabase without stale HTTP cache.
 */
export const publicSupabase: SupabaseClient = createClient(
  isSupabaseConfigured ? supabaseUrl : fallbackUrl,
  isSupabaseConfigured ? supabaseAnonKey : fallbackKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'deansys-public-anon',
    },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  }
);
