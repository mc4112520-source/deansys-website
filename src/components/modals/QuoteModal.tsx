import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Upload,
  FileText,
  Loader2,
  Copy,
  Check
} from 'lucide-react';
import {
  QuotationFormData,
  QuotationSubmissionResult
} from '../../types/quotation';
import {
  siteConfig,
  getWhatsAppLink,
  getQuotationWhatsAppLink
} from '../../config/siteConfig';
import {
  submitQuotationEnquiry,
  validateAttachmentFile,
  ALLOWED_EXTENSIONS
} from '../../services/quotationService';
import { useCatalog } from '../../context/CatalogContext';

interface QuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedService?: string;
}

export const QuoteModal: React.FC<QuoteModalProps> = ({
  isOpen,
  onClose,
  preselectedService = '3D Modeling'
}) => {
  const { services, products } = useCatalog();
  const [formData, setFormData] = useState<QuotationFormData>({
    fullName: '',
    companyName: '',
    email: '',
    phone: '',
    service: preselectedService,
    projectDescription: ''
  });

  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] = useState<QuotationSubmissionResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState<boolean>(false);
  const [honeypot, setHoneypot] = useState<string>('');

  const formLoadedAt = useRef<number>(Date.now());
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset form timer and sync preselectedService when modal opens
  useEffect(() => {
    if (isOpen) {
      formLoadedAt.current = Date.now();
      if (preselectedService) {
        setFormData(prev => ({ ...prev, service: preselectedService }));
      }
    }
  }, [isOpen, preselectedService]);

  if (!isOpen) return null;

  const baseServiceOptions = Array.from(
    new Set([
      ...services.map(s => s.title),
      ...products.map(p => p.name),
      'Other Custom Engineering Requirement'
    ])
  );

  const serviceOptions =
    preselectedService && !baseServiceOptions.includes(preselectedService)
      ? [preselectedService, ...baseServiceOptions]
      : baseServiceOptions;

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!formData.fullName.trim()) {
      errs.fullName = 'Full Name is required.';
    } else if (formData.fullName.trim().length < 2) {
      errs.fullName = 'Full Name must be at least 2 characters.';
    }

    if (formData.companyName && formData.companyName.trim().length > 200) {
      errs.companyName = 'Company name cannot exceed 200 characters.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      errs.email = 'Email address is required.';
    } else if (!emailRegex.test(formData.email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }

    const phoneRegex = /^[+0-9\s\-()]{7,25}$/;
    if (!formData.phone.trim()) {
      errs.phone = 'Phone number is required.';
    } else if (!phoneRegex.test(formData.phone.trim())) {
      errs.phone = 'Please enter a valid contact phone number (min 7 digits).';
    }

    if (!formData.projectDescription.trim()) {
      errs.projectDescription = 'Please describe your project scope.';
    } else if (formData.projectDescription.trim().length < 10) {
      errs.projectDescription = 'Please provide at least 10 characters describing your requirement.';
    }

    if (attachmentFile) {
      const fileVal = validateAttachmentFile(attachmentFile);
      if (!fileVal.valid) {
        errs.attachment = fileVal.error || 'Invalid file format or size.';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const validation = validateAttachmentFile(file);
      if (!validation.valid) {
        setErrors(prev => ({ ...prev, attachment: validation.error || 'Invalid file' }));
        setAttachmentFile(null);
      } else {
        setAttachmentFile(file);
        setErrors(prev => {
          const next = { ...prev };
          delete next.attachment;
          return next;
        });
      }
    }
  };

  const handleRemoveFile = () => {
    setAttachmentFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setErrors(prev => {
      const next = { ...prev };
      delete next.attachment;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!validate()) return;

    setIsSubmitting(true);

    try {
      const durationMs = Date.now() - formLoadedAt.current;
      const result = await submitQuotationEnquiry(formData, attachmentFile, honeypot, durationMs);
      if (result.success) {
        setSubmissionResult(result);
      } else {
        setSubmitError(result.error || 'Failed to submit quotation request. Please try again.');
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'An unexpected error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyRef = () => {
    if (submissionResult?.enquiryRef) {
      navigator.clipboard.writeText(submissionResult.enquiryRef);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2500);
    }
  };

  const handleWhatsAppFollowUp = () => {
    if (submissionResult?.enquiryRef) {
      const waLink = getQuotationWhatsAppLink(
        submissionResult.enquiryRef,
        formData.service
      );
      window.open(waLink, '_blank');
    }
  };

  const handleWhatsAppFallback = () => {
    const clientPart = formData.fullName.trim() ? ` My name is ${formData.fullName.trim()}.` : '';
    const msg = `Hello ${siteConfig.company.name}, I would like to submit an engineering quotation enquiry for "${formData.service}".${clientPart} Please assist.`;
    window.open(getWhatsAppLink(msg), '_blank');
  };

  const handleResetAndClose = () => {
    setFormData({
      fullName: '',
      companyName: '',
      email: '',
      phone: '',
      service: preselectedService,
      projectDescription: ''
    });
    setAttachmentFile(null);
    setErrors({});
    setSubmissionResult(null);
    setSubmitError(null);
    setHoneypot('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-fadeIn">
      <div 
        className="bg-white rounded-xl shadow-2xl max-w-xl w-full overflow-hidden border border-metallic-200 relative animate-scaleUp text-navy-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-navy-900 text-white p-5 sm:p-6 flex items-center justify-between border-b border-navy-800">
          <div>
            <div className="text-[11px] font-mono text-orange-400 uppercase tracking-wider font-bold">
              Engineering Quotation Desk
            </div>
            <h3 className="text-xl font-bold font-display text-white mt-0.5">
              Request a Project Quote
            </h3>
          </div>
          <button
            onClick={handleResetAndClose}
            className="p-1.5 rounded-md text-metallic-400 hover:text-white hover:bg-navy-800 transition-colors"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8 max-h-[calc(88vh-8rem)] overflow-y-auto">
          {submissionResult ? (
            /* Success State */
            <div className="text-center py-4 space-y-5">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div>
                <h4 className="text-2xl font-bold font-display text-navy-950">
                  Quotation Request Received!
                </h4>
                <p className="text-xs text-metallic-600 mt-1 max-w-md mx-auto">
                  Your engineering enquiry has been securely logged in our database. Our engineering team will review your specifications and contact you with a formal quote.
                </p>
              </div>

              {/* Unique Reference Card */}
              <div className="bg-navy-50/80 border border-navy-200/90 rounded-lg p-4 max-w-md mx-auto text-left">
                <div className="text-[11px] font-mono uppercase text-navy-700 font-semibold mb-1">
                  Enquiry Reference ID
                </div>
                <div className="flex items-center justify-between bg-white px-3 py-2 rounded border border-navy-200 font-mono text-sm font-bold text-navy-950">
                  <span className="tracking-wider">{submissionResult.enquiryRef}</span>
                  <button
                    onClick={handleCopyRef}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-metallic-600 hover:text-orange-600 transition-colors ml-2"
                    title="Copy reference ID"
                  >
                    {copiedRef ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-600 font-bold">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 pt-2 border-t border-navy-100 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-metallic-500 font-mono block text-[10px] uppercase">Service:</span>
                    <span className="font-semibold text-navy-900 truncate block">{formData.service}</span>
                  </div>
                  <div>
                    <span className="text-metallic-500 font-mono block text-[10px] uppercase">Client:</span>
                    <span className="font-semibold text-navy-900 truncate block">{formData.fullName}</span>
                  </div>
                  {attachmentFile && (
                    <div className="col-span-2">
                      <span className="text-metallic-500 font-mono block text-[10px] uppercase">Attachment:</span>
                      <span className="font-medium text-navy-900 truncate block">{attachmentFile.name} ({(attachmentFile.size / 1024).toFixed(0)} KB)</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleWhatsAppFollowUp}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-bold uppercase rounded shadow transition-colors"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Follow Up via WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="w-full sm:w-auto px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white font-mono text-xs uppercase font-bold rounded transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            /* Intake Form */
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Anti-spam invisible honeypot */}
              <div style={{ display: 'none', position: 'absolute', left: '-9999px' }} aria-hidden="true">
                <label htmlFor="quote-fax-honeypot">Anti-spam honeypot</label>
                <input
                  type="text"
                  id="quote-fax-honeypot"
                  name="fax_reference"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              {submitError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2.5 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-2">
                    <div>
                      <p className="font-semibold">Submission failed</p>
                      <p className="mt-0.5 text-red-700">{submitError}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleWhatsAppFallback}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-[11px] font-bold uppercase rounded shadow-sm transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Send via WhatsApp ({siteConfig.whatsapp.displayNumber})</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    placeholder="Full name"
                    className="w-full px-3 py-2 rounded border border-metallic-300 text-sm focus:outline-none focus:border-navy-900 disabled:bg-metallic-50 disabled:cursor-not-allowed"
                  />
                  {errors.fullName && <p className="text-red-600 text-[11px] mt-1">{errors.fullName}</p>}
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Company Name <span className="text-metallic-400 font-normal lowercase">(optional)</span>
                  </label>
                  <input
                    type="text"
                    name="companyName"
                    value={formData.companyName}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    placeholder="Company / Organization"
                    className="w-full px-3 py-2 rounded border border-metallic-300 text-sm focus:outline-none focus:border-navy-900 disabled:bg-metallic-50 disabled:cursor-not-allowed"
                  />
                  {errors.companyName && <p className="text-red-600 text-[11px] mt-1">{errors.companyName}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    placeholder="name@company.com"
                    className="w-full px-3 py-2 rounded border border-metallic-300 text-sm focus:outline-none focus:border-navy-900 disabled:bg-metallic-50 disabled:cursor-not-allowed"
                  />
                  {errors.email && <p className="text-red-600 text-[11px] mt-1">{errors.email}</p>}
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Phone / Mobile *
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    placeholder="+91 99539 68159"
                    className="w-full px-3 py-2 rounded border border-metallic-300 text-sm focus:outline-none focus:border-navy-900 disabled:bg-metallic-50 disabled:cursor-not-allowed"
                  />
                  {errors.phone && <p className="text-red-600 text-[11px] mt-1">{errors.phone}</p>}
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                  Service Required *
                </label>
                <select
                  name="service"
                  value={formData.service}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  className="w-full px-3 py-2 rounded border border-metallic-300 text-sm focus:outline-none focus:border-navy-900 bg-white disabled:bg-metallic-50 disabled:cursor-not-allowed"
                >
                  {serviceOptions.map((s, idx) => (
                    <option key={idx} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                  Project Description &amp; Scope *
                </label>
                <textarea
                  name="projectDescription"
                  rows={3}
                  value={formData.projectDescription}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  placeholder="Outline dimensions, tolerances, quantity of parts, material specifications, or timeline requirements..."
                  className="w-full px-3 py-2 rounded border border-metallic-300 text-sm focus:outline-none focus:border-navy-900 disabled:bg-metallic-50 disabled:cursor-not-allowed"
                ></textarea>
                {errors.projectDescription && <p className="text-red-600 text-[11px] mt-1">{errors.projectDescription}</p>}
              </div>

              {/* Optional CAD / Drawing Attachment Upload */}
              <div>
                <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                  CAD / 2D Drawing Attachment <span className="text-metallic-400 font-normal lowercase">(optional, max 25 MB)</span>
                </label>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  disabled={isSubmitting}
                  accept={ALLOWED_EXTENSIONS.join(',')}
                  className="hidden"
                  id="quote-attachment-file"
                />

                {!attachmentFile ? (
                  <label
                    htmlFor="quote-attachment-file"
                    className="flex flex-col items-center justify-center border-2 border-dashed border-metallic-300 hover:border-orange-500 rounded-lg p-3 text-center cursor-pointer transition-colors bg-metallic-50/50 hover:bg-orange-50/30"
                  >
                    <Upload className="w-5 h-5 text-metallic-500 mb-1" />
                    <span className="text-xs font-semibold text-navy-900">
                      Click to upload CAD model or engineering drawing
                    </span>
                    <span className="text-[10px] text-metallic-500 mt-0.5">
                      Approved: STEP, STP, IGES, SLDPRT, DWG, DXF, PDF, ZIP, PNG, JPG (max 25 MB)
                    </span>
                  </label>
                ) : (
                  <div className="flex items-center justify-between p-2.5 bg-navy-50 border border-navy-200 rounded-md">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-orange-500 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-navy-900 truncate">
                          {attachmentFile.name}
                        </p>
                        <p className="text-[10px] text-metallic-500">
                          {(attachmentFile.size / 1024).toFixed(1)} KB &bull; Attached
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      disabled={isSubmitting}
                      className="p-1 rounded text-metallic-400 hover:text-red-600 transition-colors"
                      title="Remove file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                {errors.attachment && <p className="text-red-600 text-[11px] mt-1">{errors.attachment}</p>}
              </div>

              {/* Submit / Cancel Actions */}
              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-mono uppercase text-metallic-500 hover:text-navy-900 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-orange-500 hover:bg-orange-400 disabled:bg-orange-300 text-navy-950 font-bold font-mono text-xs uppercase tracking-wider rounded shadow transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting Scope...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
