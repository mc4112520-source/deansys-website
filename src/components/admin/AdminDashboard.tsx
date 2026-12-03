import React from 'react';
import {
  Inbox,
  Clock,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  Paperclip,
  Building2,
  Calendar
} from 'lucide-react';
import { QuotationEnquiry, QuotationStatus } from '../../types/quotation';
import { EnquiryStats, QUOTATION_STATUS_META } from '../../types/admin';
import { isEnquiryArchived } from '../../services/adminEnquiryService';

interface AdminDashboardProps {
  enquiries: QuotationEnquiry[];
  stats: EnquiryStats;
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateToEnquiries: (initialFilter?: 'all' | QuotationStatus) => void;
  onSelectEnquiry: (enquiry: QuotationEnquiry) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  enquiries,
  stats,
  isLoading,
  onRefresh,
  onNavigateToEnquiries,
  onSelectEnquiry
}) => {
  const recentEnquiries = enquiries.filter((e) => !isEnquiryArchived(e)).slice(0, 6);

  const getStatusMeta = (status: string) => {
    const key = (status === 'in_progress'
      ? 'in_review'
      : status === 'completed'
        ? 'quoted'
        : status) as QuotationStatus;
    return QUOTATION_STATUS_META[key] || QUOTATION_STATUS_META.pending;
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

  const statCards = [
    {
      title: 'Total Enquiries',
      count: stats.total,
      subtitle: 'All received quotation requests',
      icon: Inbox,
      iconBg: 'bg-navy-100 text-navy-900',
      borderAccent: 'border-l-navy-900',
      filter: 'all' as const
    },
    {
      title: 'Pending Enquiries',
      count: stats.pending,
      subtitle: 'Waiting for review & quote',
      icon: Clock,
      iconBg: 'bg-amber-100 text-amber-700',
      borderAccent: 'border-l-amber-500',
      filter: 'pending' as const
    },
    {
      title: 'In-Progress Enquiries',
      count: stats.inProgress,
      subtitle: 'Currently under engineering review',
      icon: RefreshCw,
      iconBg: 'bg-blue-100 text-blue-700',
      borderAccent: 'border-l-blue-500',
      filter: 'in_review' as const
    },
    {
      title: 'Completed Enquiries',
      count: stats.completed,
      subtitle: 'Quoted active requests',
      icon: CheckCircle2,
      iconBg: 'bg-emerald-100 text-emerald-700',
      borderAccent: 'border-l-emerald-500',
      filter: 'quoted' as const
    }
  ];

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-navy-950">
            Dashboard Overview
          </h1>
          <p className="text-sm text-metallic-600 mt-0.5">
            Live quotation enquiries summary from your DEANSYS database.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-metallic-300 hover:border-navy-800 text-navy-900 text-xs font-mono font-semibold uppercase rounded-lg shadow-sm transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToEnquiries('all')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-400 text-navy-950 text-xs font-mono font-bold uppercase rounded-lg shadow-sm transition-colors"
          >
            <span>Manage Enquiries</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigateToEnquiries(card.filter)}
              className={`text-left bg-white rounded-xl p-5 border border-metallic-200 border-l-4 ${card.borderAccent} shadow-sm hover:shadow-md transition-all group`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-metallic-600">
                  {card.title}
                </span>
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${card.iconBg}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold font-display text-navy-950">
                {isLoading ? '—' : card.count}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-metallic-500">
                <span>{card.subtitle}</span>
                <ArrowRight className="w-3.5 h-3.5 text-metallic-400 group-hover:text-orange-500 group-hover:translate-x-0.5 transition-all" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Recent Enquiries Panel */}
      <div className="bg-white rounded-xl border border-metallic-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-metallic-200 flex items-center justify-between bg-surface-light/60">
          <div>
            <h2 className="text-base font-bold font-display text-navy-950">
              Latest Quotation Enquiries
            </h2>
            <p className="text-xs text-metallic-600">
              Click any enquiry to view full specifications, download CAD files, or send a WhatsApp quote.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToEnquiries('all')}
            className="text-xs font-mono font-bold text-orange-600 hover:text-orange-700 inline-flex items-center gap-1"
          >
            <span>View All ({stats.total})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentEnquiries.length === 0 ? (
          <div className="p-10 text-center text-sm text-metallic-500">
            {isLoading ? 'Loading enquiries from Supabase...' : 'No quotation enquiries have been received yet.'}
          </div>
        ) : (
          <div className="divide-y divide-metallic-200">
            {recentEnquiries.map((enquiry) => {
              const meta = getStatusMeta(enquiry.status);
              return (
                <button
                  key={enquiry.id}
                  type="button"
                  onClick={() => onSelectEnquiry(enquiry)}
                  className="w-full text-left px-6 py-4 hover:bg-navy-50/40 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-900 bg-navy-50 px-2 py-0.5 rounded border border-navy-200">
                        {enquiry.enquiry_ref}
                      </span>
                      <span className="font-semibold text-sm text-navy-950">
                        {enquiry.full_name}
                      </span>
                      {enquiry.company_name && (
                        <span className="inline-flex items-center gap-1 text-xs text-metallic-600">
                          <Building2 className="w-3 h-3" />
                          <span>{enquiry.company_name}</span>
                        </span>
                      )}
                      {enquiry.attachment_path && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-orange-700 bg-orange-50 px-2 py-0.5 rounded border border-orange-200">
                          <Paperclip className="w-3 h-3" />
                          <span>File</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-metallic-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="font-medium text-navy-800">{enquiry.service_required}</span>
                      <span>{enquiry.phone}</span>
                      <span className="truncate max-w-md">{enquiry.project_description}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="inline-flex items-center gap-1 text-xs text-metallic-500 font-mono">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatDate(enquiry.created_at)}</span>
                    </span>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${meta.badgeClass}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`}></span>
                      <span>{meta.shortLabel}</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
