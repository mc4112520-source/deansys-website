-- ============================================================
-- DEANSYS Corrective Migration: Admin Privileges & RLS Verification
-- ============================================================
-- Minimal, non-destructive fix for:
-- `permission denied for table quotation_enquiries`
--
-- Security guarantees:
-- - Does NOT modify or delete existing enquiry data.
-- - Does NOT touch storage.objects (avoids ownership rollback issues).
-- - Keeps `PUBLIC` with zero privileges on quotation_enquiries.
-- - Keeps `anon` strictly INSERT-only (no SELECT, UPDATE, or DELETE).
-- - Grants `authenticated` ONLY SELECT + UPDATE (status), strictly
--   gated by `public.is_deansys_admin()` RLS policies.
-- ============================================================

-- 1. Ensure admin check helper function is security-hardened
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

-- 2. Ensure Row Level Security is enabled on quotation_enquiries
ALTER TABLE public.quotation_enquiries ENABLE ROW LEVEL SECURITY;

-- 3. Reset authenticated privileges and grant strictly SELECT + UPDATE (status)
-- Note: Existing `anon` INSERT-only grants remain untouched.
REVOKE ALL ON TABLE public.quotation_enquiries FROM authenticated;
GRANT SELECT, UPDATE (status) ON TABLE public.quotation_enquiries TO authenticated;

-- 4. Clean up any legacy broad authenticated policies without touching anon INSERT
DROP POLICY IF EXISTS "Authenticated admins can view quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Authenticated admins can update quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Owner-only view quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Owner-only update quotation enquiries" ON public.quotation_enquiries;

-- 5. Recreate strict owner-only SELECT and status-UPDATE RLS policies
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

-- ============================================================
-- OPTIONAL VERIFICATION QUERIES (Run separately to inspect state):
--
-- 1. Confirm your owner user is registered & active:
--    SELECT id, email, role, is_active FROM public.admin_users;
--
-- 2. Inspect grants on public.quotation_enquiries:
--    SELECT grantee, privilege_type
--    FROM information_schema.table_privileges
--    WHERE table_schema = 'public' AND table_name = 'quotation_enquiries';
--
-- 3. Inspect active RLS policies on public.quotation_enquiries:
--    SELECT policyname, roles, cmd, qual, with_check
--    FROM pg_policies
--    WHERE schemaname = 'public' AND tablename = 'quotation_enquiries';
-- ============================================================
