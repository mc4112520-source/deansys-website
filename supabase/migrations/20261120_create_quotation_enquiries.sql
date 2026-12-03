-- ============================================================
-- DEANSYS Phase 1: Quotation Enquiries & Private Storage Setup
-- [FINAL AUDITED & SECURITY HARDENED - LEAST PRIVILEGE / ZERO-LEAKAGE]
-- ============================================================

-- 1. Create table for customer quotation enquiries
CREATE TABLE IF NOT EXISTS public.quotation_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_ref TEXT NOT NULL,
  full_name TEXT NOT NULL,
  company_name TEXT,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  service_required TEXT NOT NULL,
  project_description TEXT NOT NULL,
  attachment_path TEXT,
  attachment_name TEXT,
  attachment_size BIGINT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Database Constraints
  CONSTRAINT uq_quotation_enquiries_ref UNIQUE (enquiry_ref),
  CONSTRAINT chk_quotation_status CHECK (
    status IN ('pending', 'in_review', 'quoted', 'archived', 'cancelled')
  ),
  CONSTRAINT chk_full_name_length CHECK (
    char_length(trim(full_name)) >= 2 AND char_length(trim(full_name)) <= 150
  ),
  CONSTRAINT chk_company_name_length CHECK (
    company_name IS NULL OR char_length(trim(company_name)) <= 200
  ),
  CONSTRAINT chk_phone_length CHECK (
    char_length(trim(phone)) >= 7 AND char_length(trim(phone)) <= 30
  ),
  CONSTRAINT chk_email_length CHECK (
    char_length(trim(email)) >= 5 AND char_length(trim(email)) <= 255
  ),
  CONSTRAINT chk_service_required_length CHECK (
    char_length(trim(service_required)) >= 2 AND char_length(trim(service_required)) <= 150
  ),
  CONSTRAINT chk_description_length CHECK (
    char_length(trim(project_description)) >= 10 AND char_length(trim(project_description)) <= 5000
  )
);

-- 2. Indexes for fast lookup and rate-limiting enforcement
CREATE INDEX IF NOT EXISTS idx_quotation_enquiries_ref ON public.quotation_enquiries (enquiry_ref);
CREATE INDEX IF NOT EXISTS idx_quotation_enquiries_created_at ON public.quotation_enquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotation_enquiries_status ON public.quotation_enquiries (status);
CREATE INDEX IF NOT EXISTS idx_quotation_enquiries_email_created ON public.quotation_enquiries (lower(trim(email)), created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotation_enquiries_phone_created ON public.quotation_enquiries (regexp_replace(phone, '[^0-9]', '', 'g'), created_at DESC);

-- 3. Automatic updated_at timestamp trigger function
-- SECURITY DEFINER with search_path = pg_catalog, pg_temp to prevent schema shadowing attacks
-- Uses now() directly for native, accurate UTC timestamptz handling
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

-- Revoke default public execution rights to prevent RPC exploitation
REVOKE ALL ON FUNCTION public.handle_updated_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_updated_at() FROM anon;
REVOKE ALL ON FUNCTION public.handle_updated_at() FROM authenticated;

DROP TRIGGER IF EXISTS trg_quotation_enquiries_updated_at ON public.quotation_enquiries;
CREATE TRIGGER trg_quotation_enquiries_updated_at
  BEFORE UPDATE ON public.quotation_enquiries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 4. Server-Side Rate Limiting Trigger Function
-- Runs as SECURITY DEFINER with fixed search_path = pg_catalog, pg_temp.
-- Fully qualifies application tables (public.quotation_enquiries) to ensure untrusted schemas cannot shadow objects.
-- Counts recent submissions accurately without granting public visitors any SELECT access.
-- Uses transaction-level advisory locks to prevent concurrent race-condition bypasses.
-- Uses now() directly for consistent timezone comparison.
CREATE OR REPLACE FUNCTION public.check_quotation_submission_rate_limit()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
LANGUAGE plpgsql AS $$
DECLARE
  normalized_email pg_catalog.text;
  normalized_phone pg_catalog.text;
  recent_count pg_catalog.int4;
BEGIN
  normalized_email := pg_catalog.lower(pg_catalog.btrim(NEW.email));
  normalized_phone := pg_catalog.regexp_replace(NEW.phone, '[^0-9]', '', 'g');

  -- Concurrency Protection: Acquire transaction-level advisory lock on normalized email & phone
  -- Prevents race conditions where simultaneous spam requests bypass the count check
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('rate_email_' || normalized_email));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('rate_phone_' || normalized_phone));

  -- Count recent submissions within the 1-hour rolling window
  -- Fully qualified public.quotation_enquiries prevents schema shadowing
  SELECT pg_catalog.count(*) INTO recent_count
  FROM public.quotation_enquiries
  WHERE (
    pg_catalog.lower(pg_catalog.btrim(email)) = normalized_email
    OR pg_catalog.regexp_replace(phone, '[^0-9]', '', 'g') = normalized_phone
  )
  AND created_at >= (pg_catalog.now() - INTERVAL '1 hour');

  IF recent_count >= 5 THEN
    RAISE EXCEPTION 'Submission rate limit reached: Maximum 5 enquiries per hour per email or phone. Please contact DEANSYS directly via WhatsApp at +91 99539 68159.';
  END IF;

  RETURN NEW;
END;
$$;

-- Revoke default public execution rights to prevent RPC execution by external callers
REVOKE ALL ON FUNCTION public.check_quotation_submission_rate_limit() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_quotation_submission_rate_limit() FROM anon;
REVOKE ALL ON FUNCTION public.check_quotation_submission_rate_limit() FROM authenticated;

DROP TRIGGER IF EXISTS trg_quotation_rate_limit ON public.quotation_enquiries;
CREATE TRIGGER trg_quotation_rate_limit
  BEFORE INSERT ON public.quotation_enquiries
  FOR EACH ROW
  EXECUTE FUNCTION public.check_quotation_submission_rate_limit();

-- 5. Explicit Table Privileges (DCL Layer Defense-in-Depth)
-- Revoke all table privileges from PUBLIC, anon, and authenticated.
-- Explicitly grant ONLY INSERT to anon. No SELECT, UPDATE, or DELETE privileges exist.
REVOKE ALL ON TABLE public.quotation_enquiries FROM PUBLIC;
REVOKE ALL ON TABLE public.quotation_enquiries FROM anon;
REVOKE ALL ON TABLE public.quotation_enquiries FROM authenticated;

GRANT INSERT ON TABLE public.quotation_enquiries TO anon;

-- 6. Enable Row Level Security (RLS)
ALTER TABLE public.quotation_enquiries ENABLE ROW LEVEL SECURITY;

-- 7. Clean up any previous or template policies on quotation_enquiries
DROP POLICY IF EXISTS "Public visitors can submit quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Public anonymous insert quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Authenticated admins can view quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Authenticated admins can update quotation enquiries" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Enable insert for all users" ON public.quotation_enquiries;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.quotation_enquiries;

-- 8. STRICT PHASE 1 ACCESS POLICY:
-- Restricted to the 'anon' role ONLY.
-- Zero SELECT / UPDATE / DELETE permissions are granted to public or arbitrary users.
-- Does NOT require .select() on submission.
CREATE POLICY "Public anonymous insert quotation enquiries"
  ON public.quotation_enquiries
  FOR INSERT
  TO anon
  WITH CHECK (true);

-- 9. Private Supabase Storage Bucket for CAD & Drawing Attachments
-- Size limit: 25 MB (26,214,400 bytes)
-- Public: false (strictly private; never accessible to public browsing or direct URLs)
-- NOTE: application/octet-stream has been completely removed.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'quotation-attachments',
  'quotation-attachments',
  false,
  26214400,
  ARRAY[
    'application/pdf',
    'application/zip',
    'application/x-zip-compressed',
    'image/png',
    'image/jpeg',
    'image/webp',
    'model/step',
    'model/iges',
    'application/step',
    'application/x-step',
    'application/iges',
    'application/x-iges',
    'application/sla',
    'image/vnd.dwg',
    'image/vnd.dxf',
    'application/dxf',
    'application/acad',
    'application/x-acad',
    'application/sldworks',
    'application/x-sldprt',
    'application/x-sldasm'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = ARRAY[
    'application/pdf',
    'application/zip',
    'application/x-zip-compressed',
    'image/png',
    'image/jpeg',
    'image/webp',
    'model/step',
    'model/iges',
    'application/step',
    'application/x-step',
    'application/iges',
    'application/x-iges',
    'application/sla',
    'image/vnd.dwg',
    'image/vnd.dxf',
    'application/dxf',
    'application/acad',
    'application/x-acad',
    'application/sldworks',
    'application/x-sldprt',
    'application/x-sldasm'
  ];

-- 10. Clean up any previous storage policies on quotation-attachments
DROP POLICY IF EXISTS "Public visitors can upload quotation attachments" ON storage.objects;
DROP POLICY IF EXISTS "Public anonymous upload quotation attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated admins can view attachments" ON storage.objects;

-- 11. STRICT STORAGE UPLOAD POLICY:
-- Restricted to the 'anon' role ONLY and strictly scoped to 'quotation-attachments'.
-- NO public SELECT / DOWNLOAD / LISTING / DELETE policy exists on this bucket.
CREATE POLICY "Public anonymous upload quotation attachments"
  ON storage.objects
  FOR INSERT
  TO anon
  WITH CHECK (bucket_id = 'quotation-attachments');

-- 12. Remove any legacy or insecure public deletion RPC functions
-- Anonymous users are NEVER granted deletion privileges on storage objects.
-- Unreferenced or abandoned uploads are left to trusted server-side cleanup in Phase 2.
DROP FUNCTION IF EXISTS public.delete_orphaned_attachment(TEXT);

-- ============================================================
-- PHASE 2 BLUEPRINT (FOR FUTURE OWNER/ADMIN AUTHENTICATION ONLY)
-- Do NOT uncomment or apply until Phase 2 Admin Panel is implemented.
--
-- 1. Create admin allowlist table:
--    CREATE TABLE public.admin_users (
--      id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
--      email TEXT NOT NULL UNIQUE,
--      role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin')),
--      created_at TIMESTAMPTZ DEFAULT now()
--    );
--    ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
--
-- 2. Security function:
--    CREATE OR REPLACE FUNCTION public.is_deansys_admin()
--    RETURNS BOOLEAN SECURITY DEFINER
--    SET search_path = pg_catalog, pg_temp AS $$
--    BEGIN
--      RETURN EXISTS (
--        SELECT 1 FROM public.admin_users
--        WHERE id = auth.uid()
--      );
--    END;
--    $$ LANGUAGE plpgsql;
--
-- 3. Phase 2 Owner-Only Table & Storage Policies:
--    CREATE POLICY "Owner-only view enquiries"
--      ON public.quotation_enquiries FOR SELECT
--      TO authenticated USING (public.is_deansys_admin());
--
--    CREATE POLICY "Owner-only update enquiries"
--      ON public.quotation_enquiries FOR UPDATE
--      TO authenticated USING (public.is_deansys_admin())
--      WITH CHECK (public.is_deansys_admin());
--
--    CREATE POLICY "Owner-only read storage attachments"
--      ON storage.objects FOR SELECT
--      TO authenticated USING (
--        bucket_id = 'quotation-attachments' AND public.is_deansys_admin()
--      );
-- ============================================================
