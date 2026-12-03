import { QuotationEnquiry, QuotationStatus } from './quotation';

export type AdminRole = 'owner' | 'admin';

export interface AdminUser {
  id: string;
  email: string;
  full_name: string | null;
  role: AdminRole;
  is_active: boolean;
  created_at?: string;
}

export interface EnquiryStats {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
}

export type AdminStatusFilter = 'all' | QuotationStatus;

export interface StatusOptionMeta {
  value: QuotationStatus;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  dotClass: string;
}

export const QUOTATION_STATUS_META: Record<QuotationStatus, StatusOptionMeta> = {
  pending: {
    value: 'pending',
    label: 'Pending',
    shortLabel: 'Pending',
    description: 'New enquiry waiting for initial technical review',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500'
  },
  in_review: {
    value: 'in_review',
    label: 'In Progress',
    shortLabel: 'In Progress',
    description: 'Engineering team is reviewing drawings or preparing quote',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-500'
  },
  quoted: {
    value: 'quoted',
    label: 'Completed / Quoted',
    shortLabel: 'Completed',
    description: 'Quotation prepared and shared with the customer',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500'
  },
  archived: {
    value: 'archived',
    label: 'Archived',
    shortLabel: 'Archived',
    description: 'Closed or archived enquiry',
    badgeClass: 'bg-metallic-100 text-metallic-700 border-metallic-300',
    dotClass: 'bg-metallic-500'
  },
  cancelled: {
    value: 'cancelled',
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    description: 'Enquiry cancelled by customer or duplicate',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-500'
  }
};

export interface SignedUrlResult {
  signedUrl: string | null;
  error?: string;
}

export type AdminSectionView = 'dashboard' | 'enquiries' | 'archived' | 'products' | 'services';

export type EnrichedEnquiry = QuotationEnquiry;
