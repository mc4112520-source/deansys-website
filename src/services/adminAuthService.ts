import { supabase, isSupabaseConfigured, supabaseConfigErrorMessage } from '../lib/supabase';
import { AdminUser } from '../types/admin';

export interface AdminAuthResult {
  authorized: boolean;
  adminUser: AdminUser | null;
  error?: string;
}

/**
 * Checks whether the currently authenticated Supabase user
 * is registered and active inside `public.admin_users`.
 */
export const verifyAuthorizedAdmin = async (userId: string): Promise<AdminAuthResult> => {
  if (!isSupabaseConfigured) {
    return {
      authorized: false,
      adminUser: null,
      error: supabaseConfigErrorMessage || 'Supabase connection is not configured.'
    };
  }

  const { data, error } = await supabase
    .from('admin_users')
    .select('id, email, full_name, role, is_active, created_at')
    .eq('id', userId)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    return {
      authorized: false,
      adminUser: null,
      error:
        error.code === '42P01' || error.code === 'PGRST205'
          ? 'Admin authorization table (public.admin_users) is not set up yet. Please apply the Phase 2 SQL migration in Supabase.'
          : `Authorization check failed: ${error.message}`
    };
  }

  if (!data) {
    return {
      authorized: false,
      adminUser: null,
      error: 'Access denied. This account is not registered as an authorized DEANSYS administrator.'
    };
  }

  return {
    authorized: true,
    adminUser: data as AdminUser
  };
};

/**
 * Retrieves current Supabase Auth session and validates owner/admin authorization.
 */
export const getVerifiedAdminSession = async (): Promise<AdminAuthResult> => {
  if (!isSupabaseConfigured) {
    return {
      authorized: false,
      adminUser: null,
      error: supabaseConfigErrorMessage || 'Supabase connection is not configured.'
    };
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

  if (sessionError || !sessionData.session?.access_token) {
    return {
      authorized: false,
      adminUser: null
    };
  }

  // Verify the cached token is genuinely valid with Supabase Auth server
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    await supabase.auth.signOut();
    return {
      authorized: false,
      adminUser: null,
      error: 'Your admin session has expired. Please sign in again.'
    };
  }

  const authCheck = await verifyAuthorizedAdmin(userData.user.id);

  // If authenticated in Auth but not an active admin in admin_users, sign out immediately
  if (!authCheck.authorized) {
    await supabase.auth.signOut();
  }

  return authCheck;
};

/**
 * Authenticates admin via Supabase Auth email + password, then enforces admin_users allowlist.
 */
export const signInAdmin = async (email: string, password: string): Promise<AdminAuthResult> => {
  if (!isSupabaseConfigured) {
    return {
      authorized: false,
      adminUser: null,
      error:
        supabaseConfigErrorMessage ||
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password
  });

  if (error) {
    return {
      authorized: false,
      adminUser: null,
      error: error.message || 'Invalid email or password.'
    };
  }

  if (!data.user) {
    return {
      authorized: false,
      adminUser: null,
      error: 'Authentication did not return a valid user session.'
    };
  }

  const verification = await verifyAuthorizedAdmin(data.user.id);
  if (!verification.authorized) {
    await supabase.auth.signOut();
  }

  return verification;
};

/**
 * Signs out the current admin user.
 */
export const signOutAdmin = async (): Promise<void> => {
  await supabase.auth.signOut();
};
