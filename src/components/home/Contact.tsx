import React, { useState, useEffect, useRef } from 'react';
import { SectionHeader } from '../common/SectionHeader';
import { QuotationFormData, QuotationSubmissionResult } from '../../types/quotation';
import { siteConfig, getWhatsAppLink, getQuotationWhatsAppLink } from '../../config/siteConfig';
import {
  submitQuotationEnquiry,
  validateAttachmentFile,
  ALLOWED_EXTENSIONS
} from '../../services/quotationService';
import { useCatalog } from '../../context/CatalogContext';
import { SafeImage } from '../common/SafeImage';
import {
  Mail,
  Phone,
  MapPin,
  Clock,
  Send,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Upload,
  FileText,
  Loader2,
  Copy,
  Check,
  X
} from 'lucide-react';

interface ContactProps {
  preselectedService?: string;
}

export const Contact: React.FC<ContactProps> = ({ preselectedService = '' }) => {
  const { services } = useCatalog();
  const [formData, setFormData] = useState<QuotationFormData>({
    fullName: '',
    companyName: '',
    email: '',
    phone: '',
    service: preselectedService || '3D Modeling',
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

  // Update selected service if parent changes it
  useEffect(() => {
    if (preselectedService) {
      setFormData(prev => ({ ...prev, service: preselectedService }));
    }
  }, [preselectedService]);

  const baseServiceOptions = Array.from(
    new Set([...services.map(s => s.title), 'Other Custom Engineering Requirement'])
  );

  const serviceOptions =
    formData.service && !baseServiceOptions.includes(formData.service)
      ? [formData.service, ...baseServiceOptions]
      : baseServiceOptions;

  // Validation logic
  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Full Name is required.';
    } else if (formData.fullName.trim().length < 2) {
      newErrors.fullName = 'Full Name must be at least 2 characters.';
    }

    if (formData.companyName && formData.companyName.trim().length > 200) {
      newErrors.companyName = 'Company name cannot exceed 200 characters.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      newErrors.email = 'Email address is required.';
    } else if (!emailRegex.test(formData.email.trim())) {
      newErrors.email = 'Please enter a valid email address.';
    }

    const phoneRegex = /^[+0-9\s\-()]{7,25}$/;
    if (!formData.phone.trim()) {
      newErrors.phone = 'Phone number is required.';
    } else if (!phoneRegex.test(formData.phone.trim())) {
      newErrors.phone = 'Please enter a valid contact phone number (min 7 digits).';
    }

    if (!formData.service) {
      newErrors.service = 'Please select an engineering service.';
    }

    if (!formData.projectDescription.trim()) {
      newErrors.projectDescription = 'Please provide details of your engineering requirement.';
    } else if (formData.projectDescription.trim().length < 10) {
      newErrors.projectDescription = 'Please provide at least 10 characters describing your project.';
    }

    if (attachmentFile) {
      const fileValidation = validateAttachmentFile(attachmentFile);
      if (!fileValidation.valid) {
        newErrors.attachment = fileValidation.error || 'Invalid file format or size.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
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
        setSubmitError(result.error || 'Failed to submit enquiry. Please try again.');
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'An unexpected error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setFormData({
      fullName: '',
      companyName: '',
      email: '',
      phone: '',
      service: preselectedService || '3D Modeling',
      projectDescription: ''
    });
    setAttachmentFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setErrors({});
    setSubmissionResult(null);
    setSubmitError(null);
    setHoneypot('');
    formLoadedAt.current = Date.now();
  };

  const handleCopyRef = () => {
    if (submissionResult?.enquiryRef) {
      navigator.clipboard.writeText(submissionResult.enquiryRef);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2500);
    }
  };

  const handleWhatsAppQuotationFollowUp = () => {
    if (submissionResult?.enquiryRef) {
      const waLink = getQuotationWhatsAppLink(
        submissionResult.enquiryRef,
        formData.service
      );
      window.open(waLink, '_blank');
    }
  };

  // General WhatsApp click-to-chat hooked to central config
  const handleWhatsAppClick = () => {
    const text = formData.service
      ? `Hello ${siteConfig.company.name}, I am interested in your engineering services (${formData.service}). Please share more details.`
      : `Hello ${siteConfig.company.name}, I am interested in your engineering services. Please share more details.`;
    window.open(getWhatsAppLink(text), '_blank');
  };

  return (
    <section id="contact" className="py-20 bg-white relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <SectionHeader
          badge="GET IN TOUCH &bull; REQUEST A QUOTE"
          title="Submit an Engineering Enquiry"
          subtitle="Share your 2D drawings, 3D CAD requirements, or machine specifications. We review all technical inputs with confidentiality."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">

          {/* Left Column: Contact Form */}
          <div className="lg:col-span-7 bg-surface-light rounded-xl p-6 sm:p-8 border border-metallic-200/90 shadow-lg">

            <div className="flex items-center justify-between pb-4 border-b border-metallic-200 mb-6">
              <div>
                <h3 className="text-xl font-bold font-display text-navy-900">
                  Engineering Scope Intake Form
                </h3>
                <p className="text-xs text-metallic-600 mt-0.5">
                  Complete the fields below for a preliminary scope and quotation review.
                </p>
              </div>
              <span className="text-[10px] font-mono text-orange-600 bg-orange-50 px-2 py-1 rounded border border-orange-200 font-semibold">
                CONFIDENTIAL
              </span>
            </div>

            {/* Error Notification Banner */}
            {submitError && (
              <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1 space-y-2.5">
                  <div>
                    <h4 className="font-bold text-sm text-red-950">Submission Error</h4>
                    <p className="text-xs text-red-700 mt-0.5">{submitError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleWhatsAppClick}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-bold uppercase rounded shadow-sm transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Contact via WhatsApp ({siteConfig.whatsapp.displayNumber})</span>
                  </button>
                </div>
              </div>
            )}

            {/* Success State */}
            {submissionResult ? (
              <div className="p-6 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 space-y-5 animate-fadeIn">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                  </div>
                  <div>
                    <h4 className="font-bold font-display text-lg text-emerald-950">
                      Quotation Enquiry Submitted Successfully!
                    </h4>
                    <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                      Your technical requirements have been received and securely registered in our database.
                    </p>
                  </div>
                </div>

                {/* Unique Reference Card */}
                <div className="bg-white p-4 rounded-lg border border-emerald-200 shadow-sm space-y-3">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-metallic-500 font-bold block">
                      Enquiry Reference ID
                    </span>
                    <div className="flex items-center justify-between mt-1 bg-emerald-50/60 p-2.5 rounded border border-emerald-200">
                      <span className="font-mono text-base font-bold text-navy-950 tracking-wider">
                        {submissionResult.enquiryRef}
                      </span>
                      <button
                        onClick={handleCopyRef}
                        className="inline-flex items-center gap-1 text-xs font-mono text-metallic-600 hover:text-emerald-700 transition-colors px-2 py-1 bg-white rounded border border-metallic-200"
                        title="Copy Reference ID"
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
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono text-navy-900 pt-2 border-t border-metallic-100">
                    <div>
                      <span className="text-metallic-500 block text-[10px] uppercase">Client:</span>
                      <span className="font-semibold">{formData.fullName} {formData.companyName ? `(${formData.companyName})` : ''}</span>
                    </div>
                    <div>
                      <span className="text-metallic-500 block text-[10px] uppercase">Service:</span>
                      <span className="font-semibold">{formData.service}</span>
                    </div>
                    <div>
                      <span className="text-metallic-500 block text-[10px] uppercase">Contact:</span>
                      <span>{formData.email}</span>
                    </div>
                    <div>
                      <span className="text-metallic-500 block text-[10px] uppercase">Phone:</span>
                      <span>{formData.phone}</span>
                    </div>
                    {attachmentFile && (
                      <div className="sm:col-span-2">
                        <span className="text-metallic-500 block text-[10px] uppercase">Attached Drawing:</span>
                        <span className="font-medium text-emerald-800">{attachmentFile.name} ({(attachmentFile.size / 1024).toFixed(0)} KB)</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                  <button
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-metallic-700 hover:text-navy-950 underline"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Submit Another Enquiry</span>
                  </button>

                  <button
                    onClick={handleWhatsAppQuotationFollowUp}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-bold uppercase rounded shadow transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Follow Up on WhatsApp</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                {/* Anti-spam invisible honeypot */}
                <div style={{ display: 'none', position: 'absolute', left: '-9999px' }} aria-hidden="true">
                  <label htmlFor="contact-fax-honeypot">Anti-spam honeypot</label>
                  <input
                    type="text"
                    id="contact-fax-honeypot"
                    name="fax_reference"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                  />
                </div>

                {/* Full Name & Company Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="fullName" className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                      Full Name <span className="text-orange-500">*</span>
                    </label>
                    <input
                      type="text"
                      id="fullName"
                      name="fullName"
                      value={formData.fullName}
                      onChange={handleChange}
                      disabled={isSubmitting}
                      placeholder="e.g., Manish Chauhan"
                      className={`w-full px-3.5 py-2.5 rounded bg-white border text-sm text-navy-900 placeholder-metallic-400 focus:outline-none focus:ring-2 transition-all disabled:bg-metallic-50 disabled:cursor-not-allowed ${errors.fullName
                        ? 'border-red-500 focus:ring-red-200'
                        : 'border-metallic-300 focus:border-navy-800 focus:ring-navy-100'
                        }`}
                    />
                    {errors.fullName && (
                      <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>{errors.fullName}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="companyName" className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                      Company Name <span className="text-metallic-400 font-normal lowercase">(optional)</span>
                    </label>
                    <input
                      type="text"
                      id="companyName"
                      name="companyName"
                      value={formData.companyName}
                      onChange={handleChange}
                      disabled={isSubmitting}
                      placeholder="e.g., Apex Machine Works Pvt Ltd"
                      className={`w-full px-3.5 py-2.5 rounded bg-white border text-sm text-navy-900 placeholder-metallic-400 focus:outline-none focus:ring-2 transition-all disabled:bg-metallic-50 disabled:cursor-not-allowed ${errors.companyName
                        ? 'border-red-500 focus:ring-red-200'
                        : 'border-metallic-300 focus:border-navy-800 focus:ring-navy-100'
                        }`}
                    />
                    {errors.companyName && (
                      <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>{errors.companyName}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Email Address & Phone Number */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="email" className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                      Email Address <span className="text-orange-500">*</span>
                    </label>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      disabled={isSubmitting}
                      placeholder="engineer@company.com"
                      className={`w-full px-3.5 py-2.5 rounded bg-white border text-sm text-navy-900 placeholder-metallic-400 focus:outline-none focus:ring-2 transition-all disabled:bg-metallic-50 disabled:cursor-not-allowed ${errors.email
                        ? 'border-red-500 focus:ring-red-200'
                        : 'border-metallic-300 focus:border-navy-800 focus:ring-navy-100'
                        }`}
                    />
                    {errors.email && (
                      <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>{errors.email}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="phone" className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                      Phone Number <span className="text-orange-500">*</span>
                    </label>
                    <input
                      type="tel"
                      id="phone"
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      disabled={isSubmitting}
                      placeholder="+91 99539 68159"
                      className={`w-full px-3.5 py-2.5 rounded bg-white border text-sm text-navy-900 placeholder-metallic-400 focus:outline-none focus:ring-2 transition-all disabled:bg-metallic-50 disabled:cursor-not-allowed ${errors.phone
                        ? 'border-red-500 focus:ring-red-200'
                        : 'border-metallic-300 focus:border-navy-800 focus:ring-navy-100'
                        }`}
                    />
                    {errors.phone && (
                      <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>{errors.phone}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Select Service Dropdown */}
                <div>
                  <label htmlFor="service" className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                    Select Engineering Service <span className="text-orange-500">*</span>
                  </label>
                  <select
                    id="service"
                    name="service"
                    value={formData.service}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    className="w-full px-3.5 py-2.5 rounded bg-white border border-metallic-300 text-sm text-navy-900 focus:outline-none focus:border-navy-800 focus:ring-2 focus:ring-navy-100 transition-all disabled:bg-metallic-50 disabled:cursor-not-allowed"
                  >
                    {serviceOptions.map((opt, i) => (
                      <option key={i} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Project Description */}
                <div>
                  <label htmlFor="projectDescription" className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                    Project Description &amp; Technical Requirements <span className="text-orange-500">*</span>
                  </label>
                  <textarea
                    id="projectDescription"
                    name="projectDescription"
                    rows={4}
                    value={formData.projectDescription}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    placeholder="Describe your component, machinery scope, tolerances, required CAD software, or existing drawings..."
                    className={`w-full px-3.5 py-2.5 rounded bg-white border text-sm text-navy-900 placeholder-metallic-400 focus:outline-none focus:ring-2 transition-all disabled:bg-metallic-50 disabled:cursor-not-allowed ${errors.projectDescription
                      ? 'border-red-500 focus:ring-red-200'
                      : 'border-metallic-300 focus:border-navy-800 focus:ring-navy-100'
                      }`}
                  ></textarea>
                  {errors.projectDescription && (
                    <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      <span>{errors.projectDescription}</span>
                    </p>
                  )}
                </div>

                {/* Optional CAD / Drawing Attachment Input */}
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                    Attach 2D Drawing / 3D CAD File <span className="text-metallic-400 font-normal lowercase">(optional, max 25 MB)</span>
                  </label>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    disabled={isSubmitting}
                    accept={ALLOWED_EXTENSIONS.join(',')}
                    className="hidden"
                    id="contact-attachment-file"
                  />

                  {!attachmentFile ? (
                    <label
                      htmlFor="contact-attachment-file"
                      className="flex flex-col items-center justify-center border-2 border-dashed border-metallic-300 hover:border-orange-500 rounded-lg p-4 text-center cursor-pointer transition-colors bg-white hover:bg-orange-50/20"
                    >
                      <Upload className="w-5 h-5 text-metallic-500 mb-1.5" />
                      <span className="text-xs font-semibold text-navy-900">
                        Upload CAD model or production drawing
                      </span>
                      <span className="text-[11px] text-metallic-500 mt-0.5">
                        Approved: STEP, STP, IGES, SLDPRT, DWG, DXF, PDF, ZIP, PNG, JPG (max 25 MB)
                      </span>
                    </label>
                  ) : (
                    <div className="flex items-center justify-between p-3 bg-white border border-metallic-300 rounded-lg shadow-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-5 h-5 text-orange-500 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-navy-900 truncate">
                            {attachmentFile.name}
                          </p>
                          <p className="text-[10px] text-metallic-500">
                            {(attachmentFile.size / 1024).toFixed(1)} KB &bull; Ready for upload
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
                  {errors.attachment && (
                    <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      <span>{errors.attachment}</span>
                    </p>
                  )}
                </div>

                {/* Submit Action */}
                <div className="pt-2 flex flex-col sm:flex-row items-center gap-4">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-orange-500 hover:bg-orange-400 disabled:bg-orange-300 text-navy-950 font-bold font-mono text-sm uppercase tracking-wider rounded shadow-md hover:shadow-orange-500/20 active:scale-95 transition-all duration-200 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting Scope...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Submit Enquiry</span>
                      </>
                    )}
                  </button>

                  <span className="text-xs text-metallic-500 font-mono">
                    Direct engineering response within 24 hours.
                  </span>
                </div>

              </form>
            )}

          </div>

          {/* Right Column: Contact Details, WhatsApp CTA, Placeholders */}
          <div className="lg:col-span-5 space-y-6">

            {/* Facility & Engineering Consultation Desk Image */}
            <div className="relative rounded-xl overflow-hidden border border-metallic-200 shadow-md bg-navy-950 aspect-[16/9] group">
              <SafeImage
                src="https://images.unsplash.com/photo-1581092334651-ddf26d9a09d0?auto=format&fit=crop&w=1000&q=80"
                alt="DEANSYS Headquarters & Consultation Desk"
                fallbackTitle="DEANSYS Consultation Desk"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/85 via-transparent to-transparent"></div>
              <div className="absolute top-3 left-3 bg-navy-950/90 backdrop-blur-sm border border-navy-700/80 px-2.5 py-1 rounded text-[11px] font-mono text-orange-400 font-bold">
                HEADQUARTERS // TECHNICAL DESK
              </div>
              <div className="absolute bottom-3 left-3 right-3 text-white text-xs font-mono bg-navy-950/80 backdrop-blur-sm p-2 rounded border border-navy-800 flex items-center justify-between">
                <span>In-Person &amp; Remote Review</span>
                <span className="text-emerald-400 font-bold">Active</span>
              </div>
            </div>

            {/* Direct WhatsApp Callout Box */}
            <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 text-white rounded-xl p-6 sm:p-7 shadow-xl">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
                  <MessageSquare className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <span className="text-xs font-mono uppercase tracking-widest text-emerald-200 font-bold block">
                    Fast Track Engineering
                  </span>
                  <h4 className="font-display font-bold text-lg text-white">
                    Need Immediate CAD Assistance?
                  </h4>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed mb-5">
                Connect directly with our engineering desk on WhatsApp to discuss drawing revisions, urgency turnarounds, or file interchange specs.
              </p>
              <button
                type="button"
                onClick={handleWhatsAppClick}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-white text-emerald-950 font-mono text-xs font-bold uppercase tracking-wider rounded hover:bg-emerald-50 transition-colors shadow-md active:scale-95"
              >
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span>Enquire via WhatsApp</span>
              </button>
            </div>

            {/* Contact Information Placeholders Card */}
            <div className="bg-navy-900 text-white rounded-xl p-6 sm:p-7 border border-navy-800 shadow-xl space-y-6">
              <div className="pb-4 border-b border-navy-800">
                <span className="text-xs font-mono text-orange-400 uppercase tracking-wider font-semibold block mb-1">
                  OFFICE &amp; WORKSHOP DETAILS
                </span>
                <h4 className="font-display font-bold text-lg text-white">
                  Engineering Headquarters
                </h4>
              </div>

              {/* Contact list */}
              <div className="space-y-4 text-sm text-metallic-300">

                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded bg-navy-800 border border-navy-700 flex items-center justify-center text-orange-400 flex-shrink-0 mt-0.5">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-mono text-metallic-400 uppercase">Registered Address Placeholder</div>
                    <div className="text-white font-medium mt-0.5">
                      {siteConfig.contact.address}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded bg-navy-800 border border-navy-700 flex items-center justify-center text-orange-400 flex-shrink-0 mt-0.5">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-mono text-metallic-400 uppercase">Engineering Desk Email</div>
                    <a href={`mailto:${siteConfig.contact.email}`} className="text-white hover:text-orange-400 transition-colors font-medium mt-0.5 block">
                      {siteConfig.contact.email} / {siteConfig.contact.altEmail}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded bg-navy-800 border border-navy-700 flex items-center justify-center text-orange-400 flex-shrink-0 mt-0.5">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-mono text-metallic-400 uppercase">Direct Telephone Line</div>
                    <a href={`tel:${siteConfig.contact.phone}`} className="text-white hover:text-orange-400 transition-colors font-medium mt-0.5 block font-mono">
                      {siteConfig.contact.phoneDisplay} / {siteConfig.contact.altPhone}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded bg-navy-800 border border-navy-700 flex items-center justify-center text-orange-400 flex-shrink-0 mt-0.5">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-mono text-metallic-400 uppercase">Working Hours</div>
                    <div className="text-white font-medium mt-0.5">
                      {siteConfig.contact.officeHours}
                    </div>
                    <div className="text-xs text-metallic-400 mt-0.5">{siteConfig.contact.emergencySupport}</div>
                  </div>
                </div>

              </div>

              {/* Confidentiality note */}
              <div className="pt-4 border-t border-navy-800 text-[11px] font-mono text-metallic-400 leading-relaxed">
                Non-Disclosure Agreements (NDA) are willingly executed prior to receiving proprietary customer CAD databases or production drawings.
              </div>

            </div>

          </div>

        </div>

      </div>
    </section>
  );
};
