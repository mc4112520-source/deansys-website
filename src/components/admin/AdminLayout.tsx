import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  LogOut,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Menu,
  X,
  ShieldCheck,
  Package,
  Wrench,
  Archive
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { QuotationEnquiry, QuotationStatus } from '../../types/quotation';
import { AdminUser, AdminSectionView, AdminStatusFilter } from '../../types/admin';
import { getVerifiedAdminSession, signOutAdmin } from '../../services/adminAuthService';
import {
  fetchAllEnquiries,
  computeEnquiryStats,
  isEnquiryArchived,
  archiveEnquiry,
  restoreEnquiry,
  permanentlyDeleteEnquiry
} from '../../services/adminEnquiryService';
import { useCatalog } from '../../context/CatalogContext';
import { AdminLogin } from './AdminLogin';
import { AdminDashboard } from './AdminDashboard';
import { EnquiryManagement } from './EnquiryManagement';
import { EnquiryDetailModal } from './EnquiryDetailModal';
import { ProductManagement } from './ProductManagement';
import { ServiceManagement } from './ServiceManagement';

interface AdminLayoutProps {
  onExitToPublicSite: () => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ onExitToPublicSite }) => {
  const { refreshCatalog } = useCatalog();
  const [authChecking, setAuthChecking] = useState(true);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AdminSectionView>('dashboard');
  const [statusFilter, setStatusFilter] = useState<AdminStatusFilter>('all');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [enquiries, setEnquiries] = useState<QuotationEnquiry[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [selectedEnquiry, setSelectedEnquiry] = useState<QuotationEnquiry | null>(null);

  const loadEnquiries = useCallback(async () => {
    setIsLoadingData(true);
    setDataError(null);
    const res = await fetchAllEnquiries();
    if (res.error) {
      setDataError(res.error);
    }
    setEnquiries(res.enquiries);
    setIsLoadingData(false);
  }, []);

  // Verify auth & admin allowlist on mount
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const sessionResult = await getVerifiedAdminSession();
        if (!isMounted) return;

        if (sessionResult.authorized && sessionResult.adminUser) {
          setAdminUser(sessionResult.adminUser);
          setAuthError(null);
          setAuthChecking(false);
          await loadEnquiries();
        } else {
          setAdminUser(null);
          setAuthError(sessionResult.error || null);
          setAuthChecking(false);
        }
      } catch (err: any) {
        if (!isMounted) return;
        setAdminUser(null);
        setAuthError(err?.message || 'Unable to verify admin session. Please sign in.');
        setAuthChecking(false);
      }
    };

    initAuth();

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setAdminUser(null);
        setEnquiries([]);
        setSelectedEnquiry(null);
      }
    });

    return () => {
      isMounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadEnquiries]);

  const handleLoginSuccess = async (verifiedAdmin: AdminUser) => {
    setAdminUser(verifiedAdmin);
    setAuthError(null);
    await loadEnquiries();
  };

  const handleSignOut = async () => {
    await signOutAdmin();
    setAdminUser(null);
    setEnquiries([]);
    setSelectedEnquiry(null);
  };

  const handleStatusUpdated = (id: string, newStatus: QuotationStatus) => {
    setEnquiries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item))
    );
    setSelectedEnquiry((prev) =>
      prev && prev.id === id ? { ...prev, status: newStatus } : prev
    );
  };

  const handleArchiveEnquiry = async (enquiry: QuotationEnquiry) => {
    const res = await archiveEnquiry(enquiry.id);
    if (res.success) {
      const nowIso = new Date().toISOString();
      setEnquiries((prev) =>
        prev.map((item) =>
          item.id === enquiry.id ? { ...item, is_archived: true, archived_at: nowIso } : item
        )
      );
      setSelectedEnquiry((prev) =>
        prev && prev.id === enquiry.id ? { ...prev, is_archived: true, archived_at: nowIso } : prev
      );
    }
    return res;
  };

  const handleRestoreEnquiry = async (enquiry: QuotationEnquiry) => {
    const res = await restoreEnquiry(enquiry);
    if (res.success) {
      const nextStatus = res.restoredStatus || enquiry.status;
      setEnquiries((prev) =>
        prev.map((item) =>
          item.id === enquiry.id
            ? { ...item, is_archived: false, archived_at: null, status: nextStatus }
            : item
        )
      );
      setSelectedEnquiry((prev) =>
        prev && prev.id === enquiry.id
          ? { ...prev, is_archived: false, archived_at: null, status: nextStatus }
          : prev
      );
    }
    return res;
  };

  const handleDeleteEnquiry = async (enquiry: QuotationEnquiry) => {
    const res = await permanentlyDeleteEnquiry(enquiry);
    if (res.success) {
      setEnquiries((prev) => prev.filter((item) => item.id !== enquiry.id));
      setSelectedEnquiry((prev) => (prev && prev.id === enquiry.id ? null : prev));
    }
    return res;
  };

  const handleNavigateToEnquiries = (initialFilter: AdminStatusFilter = 'all') => {
    setStatusFilter(initialFilter);
    setActiveView('enquiries');
    setMobileNavOpen(false);
  };

  // Protected Route Loading Screen
  if (authChecking) {
    return (
      <div className="min-h-screen bg-navy-950 flex flex-col items-center justify-center text-white gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
        <p className="text-xs font-mono uppercase tracking-wider text-metallic-300">
          Verifying DEANSYS Admin Session...
        </p>
      </div>
    );
  }

  // Protected Route Guard: Unauthenticated or unauthorized users never see admin data
  if (!adminUser) {
    return (
      <AdminLogin
        onLoginSuccess={handleLoginSuccess}
        onBackToWebsite={onExitToPublicSite}
        initialError={authError}
      />
    );
  }

  const stats = computeEnquiryStats(enquiries);
  const archivedCount = enquiries.filter((item) => isEnquiryArchived(item)).length;

  const navItems: { id: AdminSectionView; label: string; icon: React.ElementType; badgeCount?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'enquiries', label: 'Enquiries', icon: ClipboardList, badgeCount: stats.total },
    { id: 'archived', label: 'Archived', icon: Archive, badgeCount: archivedCount },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'services', label: 'Services', icon: Wrench }
  ];

  return (
    <div className="min-h-screen bg-surface-light text-navy-900 flex flex-col lg:flex-row">
      {/* Mobile Top Bar */}
      <header className="lg:hidden bg-navy-900 text-white px-4 py-3 flex items-center justify-between border-b border-navy-800 sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-orange-500" />
          <span className="font-display font-bold text-lg">
            DEAN<span className="text-orange-500">SYS</span>{' '}
            <span className="text-xs font-mono text-metallic-400 font-normal">ADMIN</span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
          className="p-2 rounded-lg text-metallic-300 hover:text-white hover:bg-navy-800"
          aria-label="Toggle admin menu"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Sidebar Navigation */}
      <aside
        className={`${
          mobileNavOpen ? 'fixed inset-0 z-40 flex' : 'hidden'
        } lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-navy-950 text-white border-r border-navy-800`}
      >
        {/* Mobile Backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 bg-navy-950/75 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        <div className="relative z-10 flex flex-col flex-1 w-64 max-w-full bg-navy-950 justify-between">
          <div>
            {/* Brand */}
            <div className="px-5 py-5 border-b border-navy-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-navy-900 border border-orange-500/40 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-orange-500" />
                </div>
                <div>
                  <div className="font-display font-extrabold text-lg tracking-tight">
                    DEAN<span className="text-orange-500">SYS</span>
                  </div>
                  <div className="text-[10px] font-mono text-orange-400 uppercase tracking-widest">
                    Owner Console
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="lg:hidden p-1 text-metallic-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Menu Items */}
            <nav className="p-4 space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-orange-500 text-navy-950 font-bold shadow'
                        : 'text-metallic-300 hover:text-white hover:bg-navy-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badgeCount !== undefined && (
                      <span
                        className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
                          active
                            ? 'bg-navy-950/20 text-navy-950'
                            : 'bg-navy-800 text-orange-400'
                        }`}
                      >
                        {item.badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Admin Profile & Sign Out */}
          <div className="p-4 border-t border-navy-800 space-y-3">
            <div className="px-3 py-2.5 rounded-lg bg-navy-900 border border-navy-800">
              <div className="text-[10px] font-mono uppercase text-orange-400 font-bold">
                {adminUser.role} Account
              </div>
              <div className="text-xs font-medium text-white truncate mt-0.5">
                {adminUser.full_name || adminUser.email}
              </div>
              <div className="text-[11px] text-metallic-400 truncate">
                {adminUser.email}
              </div>
            </div>

            <button
              type="button"
              onClick={onExitToPublicSite}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-mono text-metallic-300 hover:text-white hover:bg-navy-900 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Public Website</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-mono font-semibold text-red-300 hover:text-white hover:bg-red-900/40 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
          {dataError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-sm">Unable to load Supabase data</h3>
                <p className="text-xs text-red-700 mt-0.5">{dataError}</p>
              </div>
            </div>
          )}

          {activeView === 'dashboard' && (
            <AdminDashboard
              enquiries={enquiries}
              stats={stats}
              isLoading={isLoadingData}
              onRefresh={loadEnquiries}
              onNavigateToEnquiries={handleNavigateToEnquiries}
              onSelectEnquiry={setSelectedEnquiry}
            />
          )}

          {activeView === 'enquiries' && (
            <EnquiryManagement
              enquiries={enquiries}
              isLoading={isLoadingData}
              mode="active"
              initialStatusFilter={statusFilter}
              onRefresh={loadEnquiries}
              onSelectEnquiry={setSelectedEnquiry}
              onArchiveEnquiry={handleArchiveEnquiry}
              onRestoreEnquiry={handleRestoreEnquiry}
              onDeleteEnquiry={handleDeleteEnquiry}
            />
          )}

          {activeView === 'archived' && (
            <EnquiryManagement
              enquiries={enquiries}
              isLoading={isLoadingData}
              mode="archived"
              onRefresh={loadEnquiries}
              onSelectEnquiry={setSelectedEnquiry}
              onArchiveEnquiry={handleArchiveEnquiry}
              onRestoreEnquiry={handleRestoreEnquiry}
              onDeleteEnquiry={handleDeleteEnquiry}
            />
          )}

          {activeView === 'products' && (
            <ProductManagement onCatalogChanged={refreshCatalog} />
          )}

          {activeView === 'services' && (
            <ServiceManagement onCatalogChanged={refreshCatalog} />
          )}
        </div>
      </main>

      {/* Enquiry Full Details Modal */}
      <EnquiryDetailModal
        enquiry={selectedEnquiry}
        onClose={() => setSelectedEnquiry(null)}
        onStatusUpdated={handleStatusUpdated}
        onArchiveEnquiry={handleArchiveEnquiry}
        onRestoreEnquiry={handleRestoreEnquiry}
        onDeleteEnquiry={handleDeleteEnquiry}
      />
    </div>
  );
};
