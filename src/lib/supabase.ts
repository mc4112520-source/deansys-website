import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Normalizes an injected Vite environment value by trimming whitespace
 * and stripping accidental surrounding quotes from dashboard/env copy-paste.
 */
const normalizeEnvValue = (rawValue: string | undefined): string => {
  if (!rawValue) return '';
  let value = rawValue.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
};

const rawSupabaseUrl = normalizeEnvValue(import.meta.env.VITE_SUPABASE_URL).replace(/\/+$/, '');
const rawSupabaseAnonKey = normalizeEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY);

const validateSupabaseConfig = (url: string, anonKey: string): string[] => {
  const issues: string[] = [];

  if (!url) {
    issues.push('VITE_SUPABASE_URL is missing');
  } else if (url.includes('your-project-ref') || url.includes('placeholder-deansys')) {
    issues.push('VITE_SUPABASE_URL is set to a placeholder value');
  } else {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') {
        issues.push('VITE_SUPABASE_URL must use https://');
      }
    } catch {
      issues.push('VITE_SUPABASE_URL is not a valid URL');
    }
  }

  if (!anonKey) {
    issues.push('VITE_SUPABASE_ANON_KEY is missing');
  } else if (
    anonKey.includes('your-anon-public-key') ||
    anonKey.includes('PASTE_PUBLISHABLE_KEY_HERE') ||
    anonKey.endsWith('.placeholder')
  ) {
    issues.push('VITE_SUPABASE_ANON_KEY is set to a placeholder value');
  } else if (anonKey.startsWith('sb_secret_')) {
    issues.push('VITE_SUPABASE_ANON_KEY must be the public anon/publishable key, not a secret key');
  } else if (anonKey.length <= 20) {
    issues.push('VITE_SUPABASE_ANON_KEY appears incomplete or invalid');
  }

  return issues;
};

export const supabaseConfigIssues: string[] = validateSupabaseConfig(
  rawSupabaseUrl,
  rawSupabaseAnonKey
);

/**
 * True only when both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are present and valid.
 */
export const isSupabaseConfigured: boolean = supabaseConfigIssues.length === 0;

export const supabaseConfigErrorMessage: string | null = isSupabaseConfigured
  ? null
  : `Supabase configuration error: ${supabaseConfigIssues.join('; ')}. ` +
    'Ensure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set in your hosting environment variables (e.g. Vercel Production) and redeploy, or in local .env.';

if (!isSupabaseConfigured && typeof window !== 'undefined') {
  console.error(`[DEANSYS Backend] ${supabaseConfigErrorMessage}`);
}

// Non-functional placeholder used only to prevent createClient() from throwing when unconfigured.
// All service modules check `isSupabaseConfigured` before issuing requests.
const fallbackUrl = 'https://placeholder-deansys.supabase.co';
const fallbackKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.placeholder';

const resolvedUrl = isSupabaseConfigured ? rawSupabaseUrl : fallbackUrl;
const resolvedAnonKey = isSupabaseConfigured ? rawSupabaseAnonKey : fallbackKey;

/**
 * Authenticated Supabase client for Owner Admin Panel sessions
 */
export const supabase: SupabaseClient = createClient(resolvedUrl, resolvedAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

/**
 * Dedicated anonymous-only Supabase client for public website reads & enquiry submissions.
 * - Never reads or sends persisted admin Auth JWTs so public operations always
 *   execute strictly under the `anon` role, even if an owner is logged into /admin
 *   in the same browser.
 * - Uses `cache: 'no-store'` on fetch so every page refresh on any device
 *   retrieves the latest live active catalog items from Supabase without stale HTTP cache.
 */
export const publicSupabase: SupabaseClient = createClient(resolvedUrl, resolvedAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: 'deansys-public-anon',
  },
  global: {
    fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
  },
});
