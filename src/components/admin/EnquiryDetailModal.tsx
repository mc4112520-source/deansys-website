import React, { useState, useEffect } from 'react';
import {
  X,
  Phone,
  Mail,
  Building2,
  Calendar,
  FileText,
  Download,
  Loader2,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  Lock,
  Copy,
  Check,
  Archive,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { QuotationEnquiry, QuotationStatus } from '../../types/quotation';
import { QUOTATION_STATUS_META } from '../../types/admin';
import {
  updateEnquiryStatus,
  getPrivateAttachmentSignedUrl,
  buildDefaultWhatsAppQuoteMessage,
  buildCustomerWhatsAppLink,
  normalizeCustomerWhatsAppNumber,
  isEnquiryArchived
} from '../../services/adminEnquiryService';
import { PermanentDeleteEnquiryModal } from './PermanentDeleteEnquiryModal';

interface EnquiryDetailModalProps {
  enquiry: QuotationEnquiry | null;
  onClose: () => void;
  onStatusUpdated: (id: string, newStatus: QuotationStatus) => void;
  onArchiveEnquiry: (enquiry: QuotationEnquiry) => Promise<{ success: boolean; error?: string }>;
  onRestoreEnquiry: (enquiry: QuotationEnquiry) => Promise<{ success: boolean; error?: string }>;
  onDeleteEnquiry: (enquiry: QuotationEnquiry) => Promise<{ success: boolean; error?: string }>;
}

export const EnquiryDetailModal: React.FC<EnquiryDetailModalProps> = ({
  enquiry,
  onClose,
  onStatusUpdated,
  onArchiveEnquiry,
  onRestoreEnquiry,
  onDeleteEnquiry
}) => {
  const [selectedStatus, setSelectedStatus] = useState<QuotationStatus>('pending');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isArchivingOrRestoring, setIsArchivingOrRestoring] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [isLoadingAttachment, setIsLoadingAttachment] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  // WhatsApp Quotation Builder state
  const [quoteAmount, setQuoteAmount] = useState('');
  const [deliveryTimeline, setDeliveryTimeline] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [messageText, setMessageText] = useState('');
  const [isMessageManuallyEdited, setIsMessageManuallyEdited] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (enquiry) {
      const normalizedStatus = (
        (enquiry.status as string) === 'in_progress'
          ? 'in_review'
          : (enquiry.status as string) === 'completed'
            ? 'quoted'
            : enquiry.status
      ) as QuotationStatus;
      setSelectedStatus(normalizedStatus);
      setStatusFeedback(null);
      setAttachmentError(null);
      setShowDeleteConfirm(false);
      setQuoteAmount('');
      setDeliveryTimeline('');
      setCustomNotes('');
      setIsMessageManuallyEdited(false);
      setMessageText(buildDefaultWhatsAppQuoteMessage(enquiry));
    }
  }, [enquiry]);

  // Keep message updated from quotation fields unless owner manually edited message body
  useEffect(() => {
    if (enquiry && !isMessageManuallyEdited) {
      setMessageText(
        buildDefaultWhatsAppQuoteMessage(enquiry, quoteAmount, deliveryTimeline, customNotes)
      );
    }
  }, [enquiry, quoteAmount, deliveryTimeline, customNotes, isMessageManuallyEdited]);

  if (!enquiry) return null;

  const statusMeta = QUOTATION_STATUS_META[selectedStatus] || QUOTATION_STATUS_META.pending;

  const archived = isEnquiryArchived(enquiry);

  const handleArchiveAction = async () => {
    setStatusFeedback(null);
    setIsArchivingOrRestoring(true);
    const res = await onArchiveEnquiry(enquiry);
    setIsArchivingOrRestoring(false);
    if (res.success) {
      onClose();
    } else {
      setStatusFeedback({ type: 'error', text: res.error || 'Could not archive enquiry.' });
    }
  };

  const handleRestoreAction = async () => {
    setStatusFeedback(null);
    setIsArchivingOrRestoring(true);
    const res = await onRestoreEnquiry(enquiry);
    setIsArchivingOrRestoring(false);
    if (res.success) {
      setStatusFeedback({ type: 'success', text: 'Enquiry restored to active Enquiries.' });
    } else {
      setStatusFeedback({ type: 'error', text: res.error || 'Could not restore enquiry.' });
    }
  };

  const handleConfirmPermanentDelete = async () => {
    setIsDeleting(true);
    const res = await onDeleteEnquiry(enquiry);
    setIsDeleting(false);
    if (res.success) {
      setShowDeleteConfirm(false);
      onClose();
    } else {
      setShowDeleteConfirm(false);
      setStatusFeedback({ type: 'error', text: res.error || 'Could not delete enquiry.' });
    }
  };

  const handleStatusSave = async (newStatus: QuotationStatus) => {
    setSelectedStatus(newStatus);
    setStatusFeedback(null);
    setIsUpdatingStatus(true);

    try {
      const res = await updateEnquiryStatus(enquiry.id, newStatus);
      if (res.success) {
        onStatusUpdated(enquiry.id, newStatus);
        setStatusFeedback({
          type: 'success',
          text: `Status updated to "${QUOTATION_STATUS_META[newStatus].label}".`
        });
      } else {
        setStatusFeedback({
          type: 'error',
          text: res.error || 'Could not update status.'
        });
      }
    } catch (err: any) {
      setStatusFeedback({
        type: 'error',
        text: err?.message || 'Unexpected error updating status.'
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleOpenAttachment = async () => {
    if (!enquiry.attachment_path) return;
    setAttachmentError(null);
    setIsLoadingAttachment(true);

    try {
      // Short-lived signed URL (5 minutes = 300s)
      const res = await getPrivateAttachmentSignedUrl(enquiry.attachment_path, 300);
      if (res.signedUrl) {
        window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
      } else {
        setAttachmentError(res.error || 'Failed to create secure attachment link.');
      }
    } catch (err: any) {
      setAttachmentError(err?.message || 'Unexpected error fetching attachment.');
    } finally {
      setIsLoadingAttachment(false);
    }
  };

  const handleOpenWhatsApp = () => {
    const waUrl = buildCustomerWhatsAppLink(enquiry.phone, messageText);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCopyRef = () => {
    navigator.clipboard.writeText(enquiry.enquiry_ref);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const formatDateTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
    } catch {
      return iso;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-metallic-200 text-navy-900 max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="bg-navy-900 text-white px-5 sm:px-6 py-4 flex items-center justify-between border-b border-navy-800 flex-shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-sm font-bold text-orange-400 tracking-wider">
              {enquiry.enquiry_ref}
            </span>
            <button
              type="button"
              onClick={handleCopyRef}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-navy-800 hover:bg-navy-700 text-[11px] font-mono text-metallic-300"
              title="Copy Reference ID"
            >
              {copiedRef ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedRef ? 'Copied' : 'Copy Ref'}</span>
            </button>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusMeta.badgeClass}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}></span>
              <span>{statusMeta.label}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-metallic-400 hover:text-white hover:bg-navy-800 transition-colors"
            aria-label="Close enquiry details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-7 overflow-y-auto space-y-6 flex-1">
          {/* Customer Information & Status Update */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Customer Profile Card */}
            <div className="lg:col-span-7 bg-surface-light rounded-xl p-5 border border-metallic-200 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono uppercase text-metallic-500 font-bold">
                    Customer Details
                  </span>
                  <h3 className="text-xl font-bold font-display text-navy-950 mt-0.5">
                    {enquiry.full_name}
                  </h3>
                  {enquiry.company_name && (
                    <div className="flex items-center gap-1.5 text-sm text-metallic-700 mt-1">
                      <Building2 className="w-4 h-4 text-orange-500" />
                      <span>{enquiry.company_name}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-metallic-200 text-sm">
                <a
                  href={`tel:${enquiry.phone}`}
                  className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-metallic-200 hover:border-orange-500 transition-colors"
                >
                  <Phone className="w-4 h-4 text-orange-500 flex-shrink-0" />
                  <span className="font-mono text-xs font-semibold text-navy-900 truncate">
                    {enquiry.phone}
                  </span>
                </a>

                <a
                  href={`mailto:${enquiry.email}`}
                  className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-metallic-200 hover:border-orange-500 transition-colors"
                >
                  <Mail className="w-4 h-4 text-orange-500 flex-shrink-0" />
                  <span className="text-xs font-medium text-navy-900 truncate">
                    {enquiry.email}
                  </span>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-metallic-600 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-metallic-400" />
                  <span>Submitted: {formatDateTime(enquiry.created_at)}</span>
                </span>
              </div>
            </div>

            {/* Status Update Panel */}
            <div className="lg:col-span-5 bg-white rounded-xl p-5 border border-metallic-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase font-bold text-navy-900">
                  Update Enquiry Status
                </span>
                {isUpdatingStatus && <Loader2 className="w-4 h-4 animate-spin text-orange-500" />}
              </div>

              <div className="grid grid-cols-1 gap-2">
                {(['pending', 'in_review', 'quoted', 'cancelled'] as QuotationStatus[]).map((statusKey) => {
                  const meta = QUOTATION_STATUS_META[statusKey];
                  const isActive = selectedStatus === statusKey;
                  return (
                    <button
                      key={statusKey}
                      type="button"
                      disabled={isUpdatingStatus || archived}
                      onClick={() => handleStatusSave(statusKey)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-between transition-all disabled:opacity-60 ${
                        isActive
                          ? 'bg-navy-900 text-white border-navy-900 shadow-sm'
                          : 'bg-surface-light text-navy-900 border-metallic-200 hover:border-navy-400'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${meta.dotClass}`}></span>
                        <span>{meta.label}</span>
                      </span>
                      {isActive && <CheckCircle2 className="w-3.5 h-3.5 text-orange-400" />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-metallic-200 flex flex-wrap gap-2">
                {!archived ? (
                  <button
                    type="button"
                    disabled={isArchivingOrRestoring}
                    onClick={handleArchiveAction}
                    className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-surface-light hover:bg-metallic-200 text-navy-900 border border-metallic-300 rounded-lg text-xs font-mono font-bold uppercase transition-colors disabled:opacity-50"
                  >
                    {isArchivingOrRestoring ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Archive className="w-3.5 h-3.5" />
                    )}
                    <span>Archive Enquiry</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isArchivingOrRestoring || isDeleting}
                      onClick={handleRestoreAction}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-mono font-bold uppercase transition-colors disabled:opacity-50"
                    >
                      {isArchivingOrRestoring ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      disabled={isArchivingOrRestoring || isDeleting}
                      onClick={() => setShowDeleteConfirm(true)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-mono font-bold uppercase transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
              </div>

              {statusFeedback && (
                <div
                  className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${
                    statusFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-800 border border-red-200'
                  }`}
                >
                  {statusFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                  )}
                  <span>{statusFeedback.text}</span>
                </div>
              )}
            </div>
          </div>

          {/* Engineering Scope & Description */}
          <div className="bg-white rounded-xl p-5 border border-metallic-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-metallic-200">
              <span className="text-xs font-mono uppercase font-bold text-metallic-600">
                Service &amp; Project Requirements
              </span>
              <span className="px-2.5 py-1 bg-orange-50 text-orange-700 border border-orange-200 rounded text-xs font-semibold">
                {enquiry.service_required}
              </span>
            </div>
            <p className="text-sm text-navy-900 leading-relaxed whitespace-pre-wrap">
              {enquiry.project_description}
            </p>
          </div>

          {/* Private CAD / Drawing Attachment Access */}
          <div className="bg-navy-50/60 rounded-xl p-5 border border-navy-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-navy-700" />
                <span className="text-xs font-mono uppercase font-bold text-navy-900">
                  Private CAD / Drawing Attachment
                </span>
              </div>
              <span className="text-[11px] font-mono text-metallic-600">
                Short-lived Signed URL (5 min)
              </span>
            </div>

            {enquiry.attachment_path ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-lg border border-metallic-200">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-6 h-6 text-orange-500 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-navy-950 truncate">
                      {enquiry.attachment_name || 'Customer Drawing Attachment'}
                    </p>
                    <p className="text-xs text-metallic-500 font-mono">
                      {enquiry.attachment_size
                        ? `${(enquiry.attachment_size / 1024).toFixed(1)} KB`
                        : 'Size unknown'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleOpenAttachment}
                  disabled={isLoadingAttachment}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-navy-900 hover:bg-navy-800 disabled:bg-navy-400 text-white text-xs font-mono font-bold uppercase rounded-lg transition-colors flex-shrink-0"
                >
                  {isLoadingAttachment ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating Link...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 text-orange-400" />
                      <span>Download / Open File</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="text-xs text-metallic-600">
                No drawing or CAD attachment was uploaded with this enquiry.
              </p>
            )}

            {attachmentError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{attachmentError}</span>
              </div>
            )}
          </div>

          {/* WhatsApp Quotation Workflow */}
          <div className="bg-emerald-50/70 rounded-xl p-5 border border-emerald-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-emerald-700" />
                <div>
                  <h4 className="text-sm font-bold font-display text-emerald-950">
                    Send Quotation via WhatsApp
                  </h4>
                  <p className="text-xs text-emerald-800">
                    Prepare your quote below and open WhatsApp to review &amp; send manually to{' '}
                    <span className="font-mono font-semibold">
                      +{normalizeCustomerWhatsAppNumber(enquiry.phone)}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase font-semibold text-emerald-950 mb-1">
                  Quotation Price / Estimate (Optional)
                </label>
                <input
                  type="text"
                  value={quoteAmount}
                  onChange={(e) => {
                    setQuoteAmount(e.target.value);
                    setIsMessageManuallyEdited(false);
                  }}
                  placeholder="e.g., INR 18,500 + GST"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-200 text-xs text-navy-900 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase font-semibold text-emerald-950 mb-1">
                  Estimated Timeline (Optional)
                </label>
                <input
                  type="text"
                  value={deliveryTimeline}
                  onChange={(e) => {
                    setDeliveryTimeline(e.target.value);
                    setIsMessageManuallyEdited(false);
                  }}
                  placeholder="e.g., 4-5 Working Days"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-200 text-xs text-navy-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase font-semibold text-emerald-950 mb-1">
                Additional Notes (Optional)
              </label>
              <input
                type="text"
                value={customNotes}
                onChange={(e) => {
                  setCustomNotes(e.target.value);
                  setIsMessageManuallyEdited(false);
                }}
                placeholder="e.g., Includes 3D STEP + 2D ASME Y14.5 production drawings."
                className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-200 text-xs text-navy-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-mono uppercase font-semibold text-emerald-950">
                  WhatsApp Message Preview (Editable)
                </label>
                {isMessageManuallyEdited && (
                  <button
                    type="button"
                    onClick={() => setIsMessageManuallyEdited(false)}
                    className="text-[11px] font-mono text-emerald-700 underline"
                  >
                    Reset to template
                  </button>
                )}
              </div>
              <textarea
                rows={6}
                value={messageText}
                onChange={(e) => {
                  setMessageText(e.target.value);
                  setIsMessageManuallyEdited(true);
                }}
                className="w-full px-3 py-2.5 rounded-lg bg-white border border-emerald-200 text-xs text-navy-900 font-sans focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-emerald-900">
                WhatsApp opens in a new tab. Message is only sent when you press Send in WhatsApp.
              </span>
              <button
                type="button"
                onClick={handleOpenWhatsApp}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-bold uppercase rounded-lg shadow transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Review &amp; Open WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Permanent Delete Confirmation Dialog (only reachable when enquiry is archived) */}
      <PermanentDeleteEnquiryModal
        enquiry={showDeleteConfirm ? enquiry : null}
        isDeleting={isDeleting}
        onCancel={() => !isDeleting && setShowDeleteConfirm(false)}
        onConfirm={handleConfirmPermanentDelete}
      />
    </div>
  );
};
