/**
 * DEANSYS - Quotation Management System Types (Phase 1)
 */

export type QuotationStatus = 'pending' | 'in_review' | 'quoted' | 'archived' | 'cancelled';

export interface QuotationEnquiry {
  id: string;
  enquiry_ref: string;
  full_name: string;
  company_name: string | null;
  phone: string;
  email: string;
  service_required: string;
  project_description: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_size: number | null;
  status: QuotationStatus;
  is_archived?: boolean;
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuotationFormData {
  fullName: string;
  companyName?: string;
  email: string;
  phone: string;
  service: string;
  projectDescription: string;
}

export interface QuotationSubmissionResult {
  success: boolean;
  enquiryRef: string;
  timestamp: string;
  data?: Partial<QuotationEnquiry>;
  error?: string;
}

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}
