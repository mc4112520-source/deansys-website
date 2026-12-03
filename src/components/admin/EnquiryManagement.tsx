import React, { useState, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  Paperclip,
  Eye,
  Building2,
  Phone,
  Mail,
  Calendar,
  Archive,
  RotateCcw,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X
} from 'lucide-react';
import { QuotationEnquiry, QuotationStatus } from '../../types/quotation';
import { AdminStatusFilter, QUOTATION_STATUS_META } from '../../types/admin';
import { isEnquiryArchived } from '../../services/adminEnquiryService';
import { PermanentDeleteEnquiryModal } from './PermanentDeleteEnquiryModal';

interface EnquiryManagementProps {
  enquiries: QuotationEnquiry[];
  isLoading: boolean;
  mode?: 'active' | 'archived';
  initialStatusFilter?: AdminStatusFilter;
  onRefresh: () => void;
  onSelectEnquiry: (enquiry: QuotationEnquiry) => void;
  onArchiveEnquiry: (enquiry: QuotationEnquiry) => Promise<{ success: boolean; error?: string }>;
  onRestoreEnquiry: (enquiry: QuotationEnquiry) => Promise<{ success: boolean; error?: string }>;
  onDeleteEnquiry: (enquiry: QuotationEnquiry) => Promise<{ success: boolean; error?: string }>;
}

export const EnquiryManagement: React.FC<EnquiryManagementProps> = ({
  enquiries,
  isLoading,
  mode = 'active',
  initialStatusFilter = 'all',
  onRefresh,
  onSelectEnquiry,
  onArchiveEnquiry,
  onRestoreEnquiry,
  onDeleteEnquiry
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AdminStatusFilter>(initialStatusFilter);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuotationEnquiry | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  React.useEffect(() => {
    setStatusFilter(initialStatusFilter);
    setActionBanner(null);
  }, [initialStatusFilter, mode]);

  const normalizeStatus = (raw: string): QuotationStatus => {
    if (raw === 'in_progress') return 'in_review';
    if (raw === 'completed') return 'quoted';
    return (raw as QuotationStatus) || 'pending';
  };

  const sectionEnquiries = useMemo(() => {
    return enquiries.filter((item) =>
      mode === 'archived' ? isEnquiryArchived(item) : !isEnquiryArchived(item)
    );
  }, [enquiries, mode]);

  const filteredEnquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return sectionEnquiries.filter((item) => {
      if (mode === 'active') {
        const normalized = normalizeStatus(item.status);
        if (statusFilter !== 'all' && normalized !== statusFilter) {
          return false;
        }
      }

      if (!q) return true;

      return (
        item.enquiry_ref.toLowerCase().includes(q) ||
        item.full_name.toLowerCase().includes(q) ||
        (item.company_name || '').toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.service_required.toLowerCase().includes(q) ||
        item.project_description.toLowerCase().includes(q)
      );
    });
  }, [sectionEnquiries, searchQuery, statusFilter, mode]);

  const filterTabs: { value: AdminStatusFilter; label: string }[] = [
    { value: 'all', label: 'All Active' },
    { value: 'pending', label: 'Pending' },
    { value: 'in_review', label: 'In Progress' },
    { value: 'quoted', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' }
  ];

  const handleArchiveClick = async (e: React.MouseEvent, enquiry: QuotationEnquiry) => {
    e.stopPropagation();
    setBusyId(enquiry.id);
    setActionBanner(null);

    const res = await onArchiveEnquiry(enquiry);
    if (res.success) {
      setActionBanner({
        type: 'success',
        text: `Enquiry ${enquiry.enquiry_ref} moved to Archived.`
      });
    } else {
      setActionBanner({
        type: 'error',
        text: res.error || 'Could not archive enquiry.'
      });
    }
    setBusyId(null);
  };

  const handleRestoreClick = async (e: React.MouseEvent, enquiry: QuotationEnquiry) => {
    e.stopPropagation();
    setBusyId(enquiry.id);
    setActionBanner(null);

    const res = await onRestoreEnquiry(enquiry);
    if (res.success) {
      setActionBanner({
        type: 'success',
        text: `Enquiry ${enquiry.enquiry_ref} restored to active Enquiries.`
      });
    } else {
      setActionBanner({
        type: 'error',
        text: res.error || 'Could not restore enquiry.'
      });
    }
    setBusyId(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setActionBanner(null);

    const res = await onDeleteEnquiry(deleteTarget);
    if (res.success) {
      setActionBanner({
        type: 'success',
        text: `Archived enquiry ${deleteTarget.enquiry_ref} has been permanently deleted.`
      });
      setDeleteTarget(null);
    } else {
      setActionBanner({
        type: 'error',
        text: res.error || 'Failed to delete enquiry.'
      });
      setDeleteTarget(null);
    }
    setIsDeleting(false);
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return iso;
    }
  };

  const isArchivedMode = mode === 'archived';

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-navy-950">
            {isArchivedMode ? 'Archived Enquiries' : 'Enquiry Management'}
          </h1>
          <p className="text-sm text-metallic-600 mt-0.5">
            {isArchivedMode
              ? 'Review archived enquiries, restore them back to active enquiries, or permanently delete them.'
              : 'Search, filter, review customer drawings, update statuses, archive old items, and prepare WhatsApp quotations.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-metallic-300 hover:border-navy-800 text-navy-900 text-xs font-mono font-semibold uppercase rounded-lg shadow-sm transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh List</span>
        </button>
      </div>

      {/* Action Feedback Banner */}
      {actionBanner && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            actionBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {actionBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            )}
            <span className="font-medium">{actionBanner.text}</span>
          </div>
          <button type="button" onClick={() => setActionBanner(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Status Filter Bar */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-metallic-200 shadow-sm space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-metallic-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by reference ID (DEN-...), customer name, company, phone, email, or service..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-surface-light border border-metallic-300 text-sm text-navy-900 placeholder-metallic-400 focus:outline-none focus:bg-white focus:border-navy-800"
          />
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {!isArchivedMode ? (
            filterTabs.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all ${
                    active
                      ? 'bg-navy-900 text-orange-400 shadow-sm'
                      : 'bg-surface-light text-metallic-700 hover:text-navy-950 border border-metallic-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-metallic-600 bg-surface-light px-3 py-1.5 rounded-lg border border-metallic-200">
              <Archive className="w-3.5 h-3.5 text-orange-500" />
              <span>Archived Records Only (Permanent Delete available here)</span>
            </span>
          )}

          <span className="ml-auto text-xs font-mono text-metallic-500">
            Showing {filteredEnquiries.length} of {sectionEnquiries.length}
          </span>
        </div>
      </div>

      {/* Results List / Table */}
      <div className="bg-white rounded-xl border border-metallic-200 shadow-sm overflow-hidden">
        {filteredEnquiries.length === 0 ? (
          <div className="p-12 text-center text-sm text-metallic-500">
            {isLoading
              ? 'Loading enquiries from Supabase...'
              : isArchivedMode
                ? 'No archived enquiries found.'
                : 'No enquiries match your current search or filter.'}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-light border-b border-metallic-200 text-[11px] font-mono uppercase text-metallic-600">
                    <th className="py-3.5 px-4 font-bold">Ref / Date</th>
                    <th className="py-3.5 px-4 font-bold">Customer &amp; Company</th>
                    <th className="py-3.5 px-4 font-bold">Contact</th>
                    <th className="py-3.5 px-4 font-bold">Service &amp; Scope</th>
                    <th className="py-3.5 px-4 font-bold">Status</th>
                    <th className="py-3.5 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-metallic-200 text-sm">
                  {filteredEnquiries.map((item) => {
                    const meta = QUOTATION_STATUS_META[normalizeStatus(item.status)];
                    const isRowBusy = busyId === item.id;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => onSelectEnquiry(item)}
                        className="hover:bg-navy-50/40 cursor-pointer transition-colors"
                      >
                        <td className="py-4 px-4 align-top whitespace-nowrap">
                          <div className="font-mono text-xs font-bold text-navy-950">
                            {item.enquiry_ref}
                          </div>
                          <div className="text-xs text-metallic-500 mt-1">
                            {formatDate(item.created_at)}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top">
                          <div className="font-semibold text-navy-950">
                            {item.full_name}
                          </div>
                          <div className="text-xs text-metallic-600 mt-0.5">
                            {item.company_name || 'Individual / Not specified'}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top">
                          <div className="font-mono text-xs text-navy-900">
                            {item.phone}
                          </div>
                          <div className="text-xs text-metallic-600 mt-0.5 truncate max-w-[190px]">
                            {item.email}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top max-w-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-xs text-navy-900">
                              {item.service_required}
                            </span>
                            {item.attachment_path && (
                              <span title="CAD/Drawing attached" className="text-orange-600">
                                <Paperclip className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-metallic-600 mt-1 line-clamp-2">
                            {item.project_description}
                          </p>
                        </td>

                        <td className="py-4 px-4 align-top whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${meta.badgeClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`}></span>
                            <span>{meta.shortLabel}</span>
                          </span>
                        </td>

                        <td className="py-4 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectEnquiry(item);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-navy-900 hover:bg-orange-500 hover:text-navy-950 text-white font-mono text-xs font-bold uppercase rounded transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Open</span>
                            </button>

                            {!isArchivedMode ? (
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={(e) => handleArchiveClick(e, item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-surface-light hover:bg-metallic-200 text-navy-900 border border-metallic-300 font-mono text-xs font-bold uppercase rounded transition-colors disabled:opacity-50"
                                title="Archive enquiry"
                              >
                                {isRowBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Archive className="w-3.5 h-3.5 text-metallic-600" />
                                )}
                                <span>Archive</span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={(e) => handleRestoreClick(e, item)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border border-emerald-200 font-mono text-xs font-bold uppercase rounded transition-colors disabled:opacity-50"
                                  title="Restore to active enquiries"
                                >
                                  {isRowBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  )}
                                  <span>Restore</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTarget(item);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 font-mono text-xs font-bold uppercase rounded transition-colors disabled:opacity-50"
                                  title="Permanently delete archived enquiry"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden divide-y divide-metallic-200">
              {filteredEnquiries.map((item) => {
                const meta = QUOTATION_STATUS_META[normalizeStatus(item.status)];
                const isRowBusy = busyId === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => onSelectEnquiry(item)}
                    className="p-4 hover:bg-navy-50/40 cursor-pointer space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-navy-950 bg-navy-50 px-2 py-0.5 rounded border border-navy-200">
                        {item.enquiry_ref}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${meta.badgeClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`}></span>
                        <span>{meta.shortLabel}</span>
                      </span>
                    </div>

                    <div>
                      <div className="font-bold text-navy-950">{item.full_name}</div>
                      {item.company_name && (
                        <div className="text-xs text-metallic-600 flex items-center gap-1 mt-0.5">
                          <Building2 className="w-3 h-3" />
                          <span>{item.company_name}</span>
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-navy-800 font-medium flex items-center gap-2">
                      <span>{item.service_required}</span>
                      {item.attachment_path && (
                        <span className="inline-flex items-center gap-1 text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200 font-mono text-[10px]">
                          <Paperclip className="w-3 h-3" />
                          <span>File</span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-metallic-600 line-clamp-2">
                      {item.project_description}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-metallic-100 text-xs text-metallic-600">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3 h-3 text-orange-500" />
                          {item.phone}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3 text-orange-500" />
                          {item.email}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                        <Calendar className="w-3 h-3" />
                        {formatDate(item.created_at)}
                      </span>
                    </div>

                    {/* Mobile Quick Actions */}
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEnquiry(item);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-navy-900 text-white font-mono text-xs font-bold uppercase rounded"
                      >
                        <Eye className="w-3.5 h-3.5 text-orange-400" />
                        <span>Open</span>
                      </button>

                      {!isArchivedMode ? (
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={(e) => handleArchiveClick(e, item)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-surface-light border border-metallic-300 text-navy-900 font-mono text-xs font-bold uppercase rounded disabled:opacity-50"
                        >
                          {isRowBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                          <span>Archive</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={(e) => handleRestoreClick(e, item)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 text-white font-mono text-xs font-bold uppercase rounded disabled:opacity-50"
                          >
                            {isRowBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3.5 h-3.5" />
                            )}
                            <span>Restore</span>
                          </button>

                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(item);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-red-600 text-white font-mono text-xs font-bold uppercase rounded disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Permanent Delete Confirmation Modal (Archived Section Only) */}
      <PermanentDeleteEnquiryModal
        enquiry={deleteTarget}
        isDeleting={isDeleting}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
