import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { QuotationEnquiry, QuotationStatus } from '../types/quotation';
import { EnquiryStats, SignedUrlResult } from '../types/admin';
import { siteConfig } from '../config/siteConfig';

export interface FetchEnquiriesResult {
  enquiries: QuotationEnquiry[];
  error?: string;
}

export interface UpdateStatusResult {
  success: boolean;
  error?: string;
}

export const isEnquiryArchived = (enquiry: QuotationEnquiry): boolean =>
  Boolean(enquiry.is_archived) || (enquiry.status || '').toLowerCase() === 'archived';

/**
 * Fetches real quotation enquiries from `public.quotation_enquiries` (RLS-protected).
 */
export const fetchAllEnquiries = async (): Promise<FetchEnquiriesResult> => {
  if (!isSupabaseConfigured) {
    return { enquiries: [], error: 'Supabase is not configured.' };
  }

  // Ensure request executes strictly with an active authenticated session (never fallback to anon)
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session?.access_token) {
    return {
      enquiries: [],
      error: 'Admin session is missing or expired. Please sign in again.'
    };
  }

  const { data, error } = await supabase
    .from('quotation_enquiries')
    .select(
      'id, enquiry_ref, full_name, company_name, phone, email, service_required, project_description, attachment_path, attachment_name, attachment_size, status, is_archived, archived_at, created_at, updated_at'
    )
    .order('created_at', { ascending: false });

  // Graceful fallback if Phase 4 archive columns migration has not yet been applied
  if (error && (error.code === '42703' || error.message.includes('is_archived'))) {
    const legacy = await supabase
      .from('quotation_enquiries')
      .select(
        'id, enquiry_ref, full_name, company_name, phone, email, service_required, project_description, attachment_path, attachment_name, attachment_size, status, created_at, updated_at'
      )
      .order('created_at', { ascending: false });

    if (legacy.error) {
      return {
        enquiries: [],
        error: `Unable to load enquiries: ${legacy.error.message}`
      };
    }

    return {
      enquiries: ((legacy.data || []) as QuotationEnquiry[]).map((row) => ({
        ...row,
        is_archived: (row.status || '').toLowerCase() === 'archived',
        archived_at: null
      }))
    };
  }

  if (error) {
    return {
      enquiries: [],
      error: `Unable to load enquiries: ${error.message}`
    };
  }

  return {
    enquiries: (data || []) as QuotationEnquiry[]
  };
};

/**
 * Computes real dashboard statistics directly from active (non-archived) Supabase rows.
 */
export const computeEnquiryStats = (enquiries: QuotationEnquiry[]): EnquiryStats => {
  let activeCount = 0;
  let pending = 0;
  let inProgress = 0;
  let completed = 0;

  for (const item of enquiries) {
    if (isEnquiryArchived(item)) continue;
    activeCount += 1;

    const status = (item.status || '').toLowerCase();
    if (status === 'pending') {
      pending += 1;
    } else if (status === 'in_review' || status === 'in_progress') {
      inProgress += 1;
    } else if (status === 'quoted' || status === 'completed') {
      completed += 1;
    }
  }

  return {
    total: activeCount,
    pending,
    inProgress,
    completed
  };
};

/**
 * Updates the status of a quotation enquiry in `public.quotation_enquiries`.
 */
export const updateEnquiryStatus = async (
  enquiryId: string,
  newStatus: QuotationStatus
): Promise<UpdateStatusResult> => {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session?.access_token) {
    return {
      success: false,
      error: 'Admin session is missing or expired. Please sign in again.'
    };
  }

  const updatePayload: Record<string, unknown> = { status: newStatus };
  if (newStatus === 'archived') {
    updatePayload.is_archived = true;
    updatePayload.archived_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from('quotation_enquiries')
    .update(updatePayload)
    .eq('id', enquiryId);

  if (error && newStatus === 'archived' && (error.code === '42703' || error.message.includes('is_archived'))) {
    const legacy = await supabase
      .from('quotation_enquiries')
      .update({ status: 'archived' })
      .eq('id', enquiryId);

    if (legacy.error) {
      return { success: false, error: `Failed to update status: ${legacy.error.message}` };
    }
    return { success: true };
  }

  if (error) {
    return {
      success: false,
      error: `Failed to update status: ${error.message}`
    };
  }

  return { success: true };
};

/**
 * Archives an enquiry while preserving its current workflow status.
 */
export const archiveEnquiry = async (enquiryId: string): Promise<UpdateStatusResult> => {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session?.access_token) {
    return { success: false, error: 'Admin session is missing or expired. Please sign in again.' };
  }

  const { error } = await supabase
    .from('quotation_enquiries')
    .update({ is_archived: true, archived_at: new Date().toISOString() })
    .eq('id', enquiryId);

  if (error && (error.code === '42703' || error.message.includes('is_archived'))) {
    const legacy = await supabase
      .from('quotation_enquiries')
      .update({ status: 'archived' })
      .eq('id', enquiryId);

    if (legacy.error) {
      return { success: false, error: `Failed to archive enquiry: ${legacy.error.message}` };
    }
    return { success: true };
  }

  if (error) {
    return { success: false, error: `Failed to archive enquiry: ${error.message}` };
  }

  return { success: true };
};

/**
 * Restores an archived enquiry back to active enquiries.
 */
export const restoreEnquiry = async (
  enquiry: QuotationEnquiry
): Promise<UpdateStatusResult & { restoredStatus?: QuotationStatus }> => {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session?.access_token) {
    return { success: false, error: 'Admin session is missing or expired. Please sign in again.' };
  }

  const targetStatus: QuotationStatus =
    (enquiry.status || '').toLowerCase() === 'archived' ? 'pending' : enquiry.status;

  const { error } = await supabase
    .from('quotation_enquiries')
    .update({
      is_archived: false,
      archived_at: null,
      status: targetStatus
    })
    .eq('id', enquiry.id);

  if (error && (error.code === '42703' || error.message.includes('is_archived'))) {
    const legacy = await supabase
      .from('quotation_enquiries')
      .update({ status: targetStatus })
      .eq('id', enquiry.id);

    if (legacy.error) {
      return { success: false, error: `Failed to restore enquiry: ${legacy.error.message}` };
    }
    return { success: true, restoredStatus: targetStatus };
  }

  if (error) {
    return { success: false, error: `Failed to restore enquiry: ${error.message}` };
  }

  return { success: true, restoredStatus: targetStatus };
};

/**
 * Permanently deletes an archived enquiry and cleans up its private attachment if present.
 * Only permitted for archived enquiries and verified active DEANSYS admins.
 */
export const permanentlyDeleteEnquiry = async (
  enquiry: QuotationEnquiry
): Promise<UpdateStatusResult> => {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  if (!isEnquiryArchived(enquiry)) {
    return {
      success: false,
      error: 'Only archived enquiries can be permanently deleted.'
    };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session?.access_token) {
    return { success: false, error: 'Admin session is missing or expired. Please sign in again.' };
  }

  const { error: deleteError } = await supabase
    .from('quotation_enquiries')
    .delete()
    .eq('id', enquiry.id);

  if (deleteError) {
    return {
      success: false,
      error:
        deleteError.code === '42501'
          ? 'Permanent delete permission is not enabled yet. Please apply the Phase 4 archive/delete SQL migration in Supabase.'
          : `Failed to delete enquiry: ${deleteError.message}`
    };
  }

  // Best-effort cleanup of attachment from private storage bucket after DB delete succeeds
  if (enquiry.attachment_path) {
    try {
      await supabase.storage
        .from('quotation-attachments')
        .remove([enquiry.attachment_path]);
    } catch {
      // Non-fatal if storage DELETE policy hasn't been added yet
    }
  }

  return { success: true };
};

/**
 * Generates a short-lived signed URL (default: 5 minutes) for an attachment
 * stored in the private `quotation-attachments` bucket.
 */
export const getPrivateAttachmentSignedUrl = async (
  attachmentPath: string,
  expiresInSeconds = 300
): Promise<SignedUrlResult> => {
  if (!isSupabaseConfigured) {
    return { signedUrl: null, error: 'Supabase is not configured.' };
  }

  if (!attachmentPath) {
    return { signedUrl: null, error: 'No attachment path on record.' };
  }

  const { data, error } = await supabase.storage
    .from('quotation-attachments')
    .createSignedUrl(attachmentPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    return {
      signedUrl: null,
      error: error?.message || 'Unable to generate secure download link.'
    };
  }

  return { signedUrl: data.signedUrl };
};

/**
 * Normalizes a customer phone number into international WhatsApp digits.
 * If 10 digits (Indian mobile without country code), prefixes '91'.
 */
export const normalizeCustomerWhatsAppNumber = (rawPhone: string): string => {
  let digits = rawPhone.replace(/[^0-9]/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = '91' + digits.slice(1);
  } else if (digits.length === 10) {
    digits = '91' + digits;
  }
  return digits;
};

/**
 * Builds the default editable WhatsApp quotation message for a customer enquiry.
 */
export const buildDefaultWhatsAppQuoteMessage = (
  enquiry: QuotationEnquiry,
  quoteAmount?: string,
  deliveryTimeline?: string,
  customNotes?: string
): string => {
  const lines = [
    `Hello ${enquiry.full_name},`,
    ``,
    `Thank you for reaching out to ${siteConfig.company.name} regarding your engineering requirement.`,
    ``,
    `*Enquiry Reference:* ${enquiry.enquiry_ref}`,
    `*Service Required:* ${enquiry.service_required}`
  ];

  if (quoteAmount && quoteAmount.trim()) {
    lines.push(`*Estimated Quotation:* ${quoteAmount.trim()}`);
  }

  if (deliveryTimeline && deliveryTimeline.trim()) {
    lines.push(`*Estimated Timeline:* ${deliveryTimeline.trim()}`);
  }

  if (customNotes && customNotes.trim()) {
    lines.push(``, `*Technical & Commercial Notes:*`, customNotes.trim());
  } else {
    lines.push(
      ``,
      `We have reviewed your requirements and would be glad to share the quotation details and discuss next steps.`
    );
  }

  lines.push(``, `Best regards,`, `${siteConfig.company.name} Engineering Desk`);

  return lines.join('\n');
};

/**
 * Constructs a WhatsApp URL targeting the customer's phone number for manual owner review & send.
 */
export const buildCustomerWhatsAppLink = (customerPhone: string, message: string): string => {
  const normalizedDigits = normalizeCustomerWhatsAppNumber(customerPhone);
  return `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(message)}`;
};
