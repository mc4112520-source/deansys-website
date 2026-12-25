import { publicSupabase, isSupabaseConfigured, supabaseConfigErrorMessage } from '../lib/supabase';
import { QuotationFormData, QuotationSubmissionResult, FileValidationResult } from '../types/quotation';

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

// Approved engineering file extensions
export const ALLOWED_EXTENSIONS = [
  '.step',
  '.stp',
  '.iges',
  '.igs',
  '.sldprt',
  '.sldasm',
  '.dwg',
  '.dxf',
  '.pdf',
  '.zip',
  '.png',
  '.jpg',
  '.jpeg'
];

// Explicitly approved MIME types (application/octet-stream strictly removed)
export const ALLOWED_MIME_TYPES = [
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

// Blocked high-risk script and executable MIME types
const DANGEROUS_MIME_TYPES = [
  'application/x-msdownload',
  'application/x-dosexec',
  'application/x-executable',
  'application/javascript',
  'application/x-javascript',
  'text/javascript',
  'text/html',
  'text/xml',
  'image/svg+xml'
];

// Anti-spam client-side rate limit settings
const RATE_LIMIT_KEY = 'deansys_enquiry_rate_limit';
const MAX_SUBMISSIONS_PER_WINDOW = 3;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Checks client-side rate limit to prevent storage abuse and automated spam
 */
export const checkClientRateLimit = (): { allowed: boolean; error?: string } => {
  try {
    const raw = sessionStorage.getItem(RATE_LIMIT_KEY);
    const timestamps: number[] = raw ? JSON.parse(raw) : [];
    const now = Date.now();

    // Filter to submissions within the window
    const recent = timestamps.filter(t => now - t < RATE_LIMIT_WINDOW_MS);

    if (recent.length >= MAX_SUBMISSIONS_PER_WINDOW) {
      const waitMinutes = Math.ceil((RATE_LIMIT_WINDOW_MS - (now - recent[0])) / 60000);
      return {
        allowed: false,
        error: `Submission rate limit reached (${MAX_SUBMISSIONS_PER_WINDOW} enquiries per 10 minutes). Please wait ${waitMinutes} minute(s) or contact DEANSYS directly via WhatsApp at +91 99539 68159.`
      };
    }

    return { allowed: true };
  } catch {
    return { allowed: true };
  }
};

/**
 * Records a successful submission timestamp for client-side rate limiting
 */
const recordSubmissionTimestamp = () => {
  try {
    const raw = sessionStorage.getItem(RATE_LIMIT_KEY);
    const timestamps: number[] = raw ? JSON.parse(raw) : [];
    const now = Date.now();
    const recent = timestamps.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
    recent.push(now);
    sessionStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(recent));
  } catch {
    // Ignore storage issues in restricted browsing
  }
};

/**
 * Validates drawing / CAD attachment file constraints strictly
 * Enforces BOTH extension and explicit MIME type whitelist.
 * application/octet-stream and unknown types are rejected.
 */
export const validateAttachmentFile = (file: File): FileValidationResult => {
  if (!file || file.size <= 0) {
    return {
      valid: false,
      error: 'Selected file is empty or invalid.'
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds the 25 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB). Please compress the CAD file.`
    };
  }

  const fileName = file.name.trim();

  // Prevent path traversal attempts
  if (fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
    return {
      valid: false,
      error: 'Invalid file name. Path traversal characters are not permitted.'
    };
  }

  // 1. Verify extension
  const lowerName = fileName.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some(ext => lowerName.endsWith(ext));

  if (!hasValidExt) {
    return {
      valid: false,
      error: `Unsupported file extension. Approved formats: ${ALLOWED_EXTENSIONS.join(', ')}`
    };
  }

  // 2. Reject blocked dangerous MIME types
  const fileMime = file.type ? file.type.toLowerCase().trim() : '';

  if (fileMime && DANGEROUS_MIME_TYPES.includes(fileMime)) {
    return {
      valid: false,
      error: 'Security restriction: executable, script, or web document files are strictly forbidden.'
    };
  }

  // 3. Reject generic application/octet-stream or unknown/empty MIME types
  if (!fileMime) {
    return {
      valid: false,
      error: 'Unrecognized file type: Missing MIME type. If your CAD system did not register a MIME type, please archive the file into a .zip (which has a recognized application/zip MIME type).'
    };
  }

  if (fileMime === 'application/octet-stream') {
    return {
      valid: false,
      error: 'Security restriction: Generic binary files (application/octet-stream) are rejected. Please package your CAD drawings into a .zip archive (application/zip) or upload a verified PDF.'
    };
  }

  // 4. Verify against approved MIME whitelist
  if (!ALLOWED_MIME_TYPES.includes(fileMime)) {
    return {
      valid: false,
      error: `Unsupported MIME type (${fileMime}). Allowed types are limited to validated engineering CAD models, drawings, PDFs, and ZIP archives.`
    };
  }

  return { valid: true };
};

/**
 * Generates a unique, standardized DEANSYS enquiry reference ID
 * Format: DEN-YYYYMMDD-XXXX (e.g. DEN-20261120-K7T9)
 */
export const generateEnquiryRef = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dateSegment = `${year}${month}${day}`;

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let randomSegment = '';
  for (let i = 0; i < 4; i++) {
    randomSegment += chars.charAt(Math.floor(Math.random() * chars.length));
  }

  return `DEN-${dateSegment}-${randomSegment}`;
};

/**
 * Sanitizes a filename for storage paths
 */
const sanitizeFileName = (fileName: string): string => {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 100);
};

/**
 * Submits a quotation enquiry to Supabase PostgreSQL database
 * and uploads optional CAD/Drawing attachment to private Supabase Storage.
 * 
 * Strict Security Rules:
 * - Does NOT call .select() or require SELECT permissions from anon.
 * - Does NOT expose any client-side deletion RPC to anonymous callers.
 * - Never returns success unless verified and committed in Supabase.
 */
export const submitQuotationEnquiry = async (
  formData: QuotationFormData,
  attachmentFile?: File | null,
  honeypotValue?: string,
  submissionDurationMs?: number
): Promise<QuotationSubmissionResult> => {
  const enquiryRef = generateEnquiryRef();
  const timestamp = new Date().toISOString();

  // 1. Anti-spam honeypot verification
  if (honeypotValue && honeypotValue.trim().length > 0) {
    console.warn('[Anti-Spam] Honeypot triggered. Submission aborted.');
    return {
      success: false,
      enquiryRef,
      timestamp,
      error: 'Submission verification failed. Please refresh the page and try again.'
    };
  }

  // 2. Anti-spam time-lock: reject automated bots filling form in < 2000ms
  if (submissionDurationMs !== undefined && submissionDurationMs < 2000) {
    return {
      success: false,
      enquiryRef,
      timestamp,
      error: 'Submission received too quickly. Please take a moment to review your enquiry.'
    };
  }

  // 3. Client rate limit check
  const rateLimit = checkClientRateLimit();
  if (!rateLimit.allowed) {
    return {
      success: false,
      enquiryRef,
      timestamp,
      error: rateLimit.error || 'Rate limit exceeded. Please wait a few minutes before submitting.'
    };
  }

  // 4. Validate attachment if present
  if (attachmentFile) {
    const fileValidation = validateAttachmentFile(attachmentFile);
    if (!fileValidation.valid) {
      return {
        success: false,
        enquiryRef,
        timestamp,
        error: fileValidation.error || 'Invalid attachment file.'
      };
    }
  }

  // 5. Backend connection validation
  if (!isSupabaseConfigured) {
    console.error(
      `[DEANSYS Backend] Submission blocked: ${supabaseConfigErrorMessage || 'Supabase environment variables are missing or invalid.'}`
    );
    return {
      success: false,
      enquiryRef,
      timestamp,
      error: 'Backend quotation service is currently unconfigured or unavailable. Your enquiry was NOT saved. Please contact DEANSYS engineering desk directly via WhatsApp at +91 99539 68159 or email contact@deansys.com.'
    };
  }

  let attachmentPath: string | null = null;

  try {
    // 6. Upload attachment to private Supabase Storage bucket if provided
    if (attachmentFile) {
      const date = new Date();
      const year = date.getUTCFullYear();
      const month = String(date.getUTCMonth() + 1).padStart(2, '0');
      const safeName = sanitizeFileName(attachmentFile.name);
      const storageKey = `enquiries/${year}/${month}/${enquiryRef}_${safeName}`;

      const { data: uploadData, error: uploadError } = await publicSupabase.storage
        .from('quotation-attachments')
        .upload(storageKey, attachmentFile, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        console.error('[Quotation Storage Error]:', uploadError);
        throw new Error(`Failed to upload attachment: ${uploadError.message}`);
      }

      attachmentPath = uploadData?.path || storageKey;
    }

    // 7. Insert record into quotation_enquiries table
    // CRITICAL:
    // - Uses `publicSupabase` so submission always runs strictly as `anon` (never `authenticated`).
    // - Do NOT use .select() or .single()! This avoids requiring public SELECT RLS permission.
    // - Do NOT send `status` from the public client; let the DB DEFAULT ('pending') + column-level INSERT grants enforce it.
    const { error: insertError } = await publicSupabase
      .from('quotation_enquiries')
      .insert([
        {
          enquiry_ref: enquiryRef,
          full_name: formData.fullName.trim(),
          company_name: formData.companyName?.trim() || null,
          phone: formData.phone.trim(),
          email: formData.email.trim(),
          service_required: formData.service,
          project_description: formData.projectDescription.trim(),
          attachment_path: attachmentPath,
          attachment_name: attachmentFile?.name || null,
          attachment_size: attachmentFile?.size || null
        }
      ]);

    if (insertError) {
      console.error('[Quotation Database Error]:', insertError);
      // Note: Orphan upload cleanup is left to a trusted server-side cron or Edge Function
      // to avoid exposing client-side deletion RPC permissions to anonymous visitors.
      throw new Error(`Database error: ${insertError.message}`);
    }

    // Record submission for rate limiting
    recordSubmissionTimestamp();

    return {
      success: true,
      enquiryRef,
      timestamp
    };
  } catch (err: any) {
    return {
      success: false,
      enquiryRef,
      timestamp,
      error: err.message || 'An unexpected error occurred while saving your enquiry to the database. Please try again or reach out via WhatsApp.'
    };
  }
};
