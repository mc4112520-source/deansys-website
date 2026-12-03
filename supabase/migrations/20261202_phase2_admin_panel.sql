-- ============================================================
-- DEANSYS Phase 2: Owner-Only Admin Panel & RLS Authorization
-- ============================================================
-- IMPORTANT:
-- Run this migration in your Supabase SQL Editor AFTER Phase 1.
-- It does NOT weaken any Phase 1 public/anon restrictions.
-- Public visitors remain strictly limited to INSERT-only on
-- quotation_enquiries and INSERT-only on quotation-attachments.
-- ============================================================

-- 1. Create Admin Allowlist Table (Owner/Admin Authorization)
-- Only users explicitly registered here with is_active = true
-- are recognized as DEANSYS administrators.
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS and lock down privileges on admin_users
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.admin_users FROM PUBLIC;
REVOKE ALL ON TABLE public.admin_users FROM anon;
REVOKE ALL ON TABLE public.admin_users FROM authenticated;

-- Authenticated users may only check their own active admin row
GRANT SELECT ON TABLE public.admin_users TO authenticated;

DROP POLICY IF EXISTS "Users can verify their own active admin record" ON public.admin_users;
CREATE POLICY "Users can verify their own active admin record"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id AND is_active = true);

-- Ensure updated_at trigger function exists safely
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_updated_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_updated_at() FROM anon;
REVOKE ALL ON FUNCTION public.handle_updated_at() FROM authenticated;

-- Keep updated_at synced on admin_users
DROP TRIGGER IF EXISTS trg_admin_users_updated_at ON public.admin_users;
CREATE TRIGGER trg_admin_users_updated_at
  BEFORE UPDATE ON public.admin_users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 2. Security-Hardened Admin Verification Function
-- Runs as SECURITY DEFINER with search_path = pg_catalog, pg_temp
-- to prevent schema shadowing and recursion inside RLS policies.
CREATE OR REPLACE FUNCTION public.is_deansys_admin()
RETURNS BOOLEAN
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
LANGUAGE plpgsql AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE id = auth.uid()
      AND is_active = true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_deansys_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_deansys_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_deansys_admin() TO authenticated;

-- 3. Grant Table Privileges for Authorized Authenticated Session
-- Reset authenticated privileges first so no accidental DELETE/INSERT remains,
-- then grant strictly SELECT and UPDATE (status).
-- Note: Actual row access is gated strictly by public.is_deansys_admin() RLS policies.
-- Anon permissions on public.quotation_enquiries remain untouched (INSERT-only).
REVOKE ALL ON TABLE public.quotation_enquiries FROM authenticated;
GRANT SELECT, UPDATE (status) ON TABLE public.quotation_enquiries TO authenticated;

-- 4. Owner-Only RLS Policies on public.quotation_enquiries
DROP POLICY IF EXISTS "Authenticated admins can view quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Authenticated admins can update quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Owner-only view quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Owner-only update quotation enquiries" ON public.quotation_enquiries;

CREATE POLICY "Owner-only view quotation enquiries"
  ON public.quotation_enquiries
  FOR SELECT
  TO authenticated
  USING (public.is_deansys_admin());

CREATE POLICY "Owner-only update quotation enquiries"
  ON public.quotation_enquiries
  FOR UPDATE
  TO authenticated
  USING (public.is_deansys_admin())
  WITH CHECK (public.is_deansys_admin());

-- 5. Owner-Only Storage Access Policy for Private Signed URLs
-- Allows verified admins to read/create short-lived signed URLs for
-- files inside the private 'quotation-attachments' bucket.
DROP POLICY IF EXISTS "Authenticated admins can view attachments" ON storage.objects;
DROP POLICY IF EXISTS "Owner-only read quotation attachments" ON storage.objects;

CREATE POLICY "Owner-only read quotation attachments"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'quotation-attachments'
    AND public.is_deansys_admin()
  );

-- ============================================================
-- OWNER SETUP STEP (REQUIRED ONCE IN SUPABASE):
--
-- 1. Create the Owner account in Supabase Dashboard:
--    Authentication -> Users -> Add User (Create new user with Email & Password)
--    Confirm/auto-verify the user email.
--
-- 2. Register that exact User UID & Email into public.admin_users:
--    INSERT INTO public.admin_users (id, email, full_name, role, is_active)
--    SELECT id, email, 'DEANSYS Owner', 'owner', true
--    FROM auth.users
--    WHERE email = 'your-admin-email@example.com'
--    ON CONFLICT (id) DO UPDATE SET is_active = true, role = 'owner';
-- ============================================================

