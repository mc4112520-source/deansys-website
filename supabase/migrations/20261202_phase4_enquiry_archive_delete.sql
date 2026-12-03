-- ============================================================
-- DEANSYS Phase 4: Enquiry Archive, Restore & Permanent Delete
-- ============================================================
-- Run this migration in Supabase SQL Editor AFTER Phase 2 &
-- the admin grants fix migration.
--
-- Security & Data Preservation Guarantees:
-- - Does NOT delete or alter existing enquiry records or attachments.
-- - Preserves all Phase 1 anonymous INSERT-only restrictions.
-- - Only verified active DEANSYS admins (public.is_deansys_admin())
--   can archive, restore, or permanently delete enquiries.
-- - Permanent DELETE is allowed ONLY when the enquiry is archived.
-- ============================================================

-- 1. Add archive tracking columns (preserving existing rows & status values)
ALTER TABLE public.quotation_enquiries
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- Sync any existing rows that were already marked status = 'archived'
UPDATE public.quotation_enquiries
SET
  is_archived = true,
  archived_at = COALESCE(archived_at, updated_at, created_at)
WHERE status = 'archived'
  AND is_archived = false;

CREATE INDEX IF NOT EXISTS idx_quotation_enquiries_archived_created
  ON public.quotation_enquiries (is_archived, created_at DESC);

-- 2. Update authenticated privileges cleanly (anon stays INSERT-only)
-- Allow authenticated admins to read enquiries, update status/archive flags,
-- and delete (strictly gated by RLS to archived rows + active admins).
REVOKE ALL ON TABLE public.quotation_enquiries FROM authenticated;
GRANT SELECT, UPDATE (status, is_archived, archived_at), DELETE ON TABLE public.quotation_enquiries TO authenticated;

-- 3. Update / Create strict owner-only RLS policies on quotation_enquiries
DROP POLICY IF EXISTS "Owner-only view quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Owner-only update quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Owner-only delete archived quotation enquiries" ON public.quotation_enquiries;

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

-- Permanent deletion is permitted ONLY for active DEANSYS admins AND ONLY on archived enquiries
CREATE POLICY "Owner-only delete archived quotation enquiries"
  ON public.quotation_enquiries
  FOR DELETE
  TO authenticated
  USING (
    public.is_deansys_admin()
    AND (is_archived = true OR status = 'archived')
  );

-- 4. Optional Attachment Cleanup Policy on private 'quotation-attachments'
-- Allows verified active DEANSYS admins to delete attached files when
-- permanently deleting an archived enquiry.
DROP POLICY IF EXISTS "Owner-only delete quotation attachments" ON storage.objects;
CREATE POLICY "Owner-only delete quotation attachments"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'quotation-attachments'
    AND public.is_deansys_admin()
  );
