import React from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import { QuotationEnquiry } from '../../types/quotation';

interface PermanentDeleteEnquiryModalProps {
  enquiry: QuotationEnquiry | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const PermanentDeleteEnquiryModal: React.FC<PermanentDeleteEnquiryModalProps> = ({
  enquiry,
  isDeleting,
  onCancel,
  onConfirm
}) => {
  if (!enquiry) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-navy-950/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => !isDeleting && onCancel()}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-red-200 text-navy-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-red-600 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-white flex-shrink-0" />
            <h3 className="font-bold font-display text-base">
              Confirm Permanent Deletion
            </h3>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="p-1 rounded text-red-100 hover:text-white hover:bg-red-700 transition-colors"
            aria-label="Close confirmation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="bg-surface-light border border-metallic-200 rounded-lg p-3.5 space-y-1.5">
            <div className="text-[11px] font-mono uppercase text-metallic-500 font-bold">
              Enquiry Reference
            </div>
            <div className="font-mono text-base font-extrabold text-navy-950 tracking-wider">
              {enquiry.enquiry_ref}
            </div>
            <div className="text-xs text-metallic-700 pt-1">
              Customer: <strong className="text-navy-950">{enquiry.full_name}</strong>
              {enquiry.company_name ? ` (${enquiry.company_name})` : ''}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed">
            <strong>Warning:</strong> This action cannot be undone. Permanently deleting this enquiry will remove the database record and any attached CAD/drawing file forever.
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={isDeleting}
              onClick={onCancel}
              className="w-full sm:w-auto px-4 py-2.5 rounded-lg border border-metallic-300 text-xs font-mono font-bold uppercase text-navy-900 hover:bg-surface-light transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={onConfirm}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-mono font-bold uppercase rounded-lg shadow transition-colors"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Permanently</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
