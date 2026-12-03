import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  ArrowLeft,
  ShieldCheck
} from 'lucide-react';
import { signInAdmin } from '../../services/adminAuthService';
import { AdminUser } from '../../types/admin';

interface AdminLoginProps {
  onLoginSuccess: (adminUser: AdminUser) => void;
  onBackToWebsite: () => void;
  initialError?: string | null;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  onLoginSuccess,
  onBackToWebsite,
  initialError = null
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  useEffect(() => {
    setErrorMessage(initialError);
  }, [initialError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your admin email and password.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await signInAdmin(email, password);
      if (result.authorized && result.adminUser) {
        onLoginSuccess(result.adminUser);
      } else {
        setErrorMessage(result.error || 'Authentication failed. Only authorized DEANSYS admins can log in.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unexpected error during login.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy-950 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Subtle blueprint grid background */}
      <div className="absolute inset-0 bg-grid-pattern-dark opacity-25 pointer-events-none"></div>
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-orange-500/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="relative z-10 sm:mx-auto sm:w-full sm:max-w-md">
        {/* Back to Website */}
        <button
          type="button"
          onClick={onBackToWebsite}
          className="inline-flex items-center gap-2 text-xs font-mono text-metallic-300 hover:text-orange-400 transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to DEANSYS Public Website</span>
        </button>

        {/* Branding Header */}
        <div className="bg-navy-900 border border-navy-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-6 py-6 bg-navy-950/60 border-b border-navy-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-navy-800 border border-orange-500/40 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-orange-500" />
              </div>
              <div>
                <div className="font-display font-extrabold text-xl text-white tracking-tight">
                  DEAN<span className="text-orange-500">SYS</span>
                </div>
                <p className="text-[11px] font-mono text-metallic-400 uppercase tracking-wider">
                  Owner Quotation Portal
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded bg-orange-500/15 border border-orange-500/30 text-[10px] font-mono font-bold text-orange-400 uppercase">
              Admin Only
            </span>
          </div>

          <div className="p-6 sm:p-8 bg-white text-navy-900">
            <h1 className="text-xl font-bold font-display text-navy-950">
              Sign in to Admin Dashboard
            </h1>
            <p className="text-xs text-metallic-600 mt-1 mb-6">
              Access customer enquiries, CAD attachments, and WhatsApp quotation tools.
            </p>

            {errorMessage && (
              <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="admin-email" className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-metallic-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading}
                    placeholder="owner@deansys.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm text-navy-900 focus:outline-none focus:border-navy-800 focus:ring-2 focus:ring-navy-100 disabled:bg-metallic-50"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-metallic-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isLoading}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-metallic-300 text-sm text-navy-900 focus:outline-none focus:border-navy-800 focus:ring-2 focus:ring-navy-100 disabled:bg-metallic-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-metallic-400 hover:text-navy-900"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 bg-orange-500 hover:bg-orange-400 disabled:bg-orange-300 text-navy-950 font-bold font-mono text-xs uppercase tracking-wider rounded-lg shadow-md transition-colors"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Access...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Sign In Securely</span>
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-metallic-200 text-[11px] text-metallic-500 leading-relaxed">
              Protected by Supabase Authentication &amp; Row Level Security. Unauthorized accounts are automatically blocked.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
