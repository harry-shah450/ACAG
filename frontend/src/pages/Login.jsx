import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageToggle } from '../components/common/LanguageToggle';
import { Home, Lock, Mail, Globe, Eye, EyeOff } from 'lucide-react';
import { Spinner } from '../components/common/Spinner';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Login = () => {
  const { login, isAuthenticated } = useAuth();
  const { t, isRTL, language } = useLanguage();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (isAuthenticated) {
      navigate('/');
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError(t('gmailError'));
      return;
    }
    if (!password) {
      setError(t('loginError'));
      return;
    }
    setError('');
    setLoading(true);
    try {
      await login(cleanEmail, password);
      navigate('/');
    } catch (err) {
      const details = err?.response?.data?.details;
      const firstErr =
        details && typeof details === 'object'
          ? Object.values(details).flat()[0]
          : null;
      setError(firstErr || err?.response?.data?.message || err.message || t('loginError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#0F172A] flex flex-col justify-center pt-16 pb-10 sm:py-10 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Top Language Bar */}
      <div className="absolute top-5 right-5 z-20 flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-[#CBD5E1] shadow-sm">
        <Globe className="h-4 w-4 text-[#064E3B]" />
        <LanguageToggle />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center z-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-[#064E3B] text-white border border-[#047857]">
          <Home className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-2xl font-bold tracking-tight text-white">
          {t('brandTitle')}
        </h2>
        <p className="mt-1 text-xs font-semibold tracking-widest uppercase text-[#FBBF24]">
          {t('brandSubtitle')}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-lg z-10 px-3 sm:px-4">
        <div className="bg-white overflow-hidden shadow-xl rounded-xl border border-[#CBD5E1]">
          <div className="bg-[#064E3B] px-6 py-4 text-white flex items-center justify-between border-b border-[#047857]">
            <div>
              <h3 className="text-sm font-bold text-white">
                {language === 'ur' ? 'سرکاری پورٹل لاگ ان' : 'Government Administrative Sign In'}
              </h3>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                {language === 'ur' ? 'حکومت پنجاب • اپنی چھت اپنا گھر' : 'Government of Punjab • Official Portal'}
              </p>
            </div>
            <LanguageToggle />
          </div>

          <div className="p-6 sm:p-8">
            {error && (
              <div className="mb-5 rounded-md bg-[#FEE2E2] border border-[#FCA5A5] p-3 text-xs text-[#991B1B] font-semibold flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#B91C1C] shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                  {t('gmailAddress')}
                </label>
                <div className="mt-1 relative">
                  <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#64748B]`}>
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`block w-full ${isRTL ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'} py-2.5 text-sm border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white text-[#0F172A]`}
                    placeholder="Enter your Email"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                  {t('password')}
                </label>
                <div className="mt-1 relative">
                  <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#64748B]`}>
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`block w-full ${isRTL ? 'pr-10 pl-10 text-right' : 'pl-10 pr-10'} py-2.5 text-sm border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white text-[#0F172A]`}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className={`absolute inset-y-0 ${isRTL ? 'left-0 pl-3' : 'right-0 pr-3'} flex items-center text-[#64748B] hover:text-[#064E3B] cursor-pointer`}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className={`mt-2 flex ${isRTL ? 'justify-start' : 'justify-end'}`}>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-[#064E3B] hover:text-[#047857] hover:underline transition"
                  >
                    {t('forgotPassword')}
                  </Link>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#047857] transition disabled:opacity-50 mt-2 cursor-pointer"
              >
                {loading ? <Spinner size="sm" /> : t('signIn')}
              </button>
            </form>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center text-xs text-slate-300 font-medium">
          {t('copyright')}
        </div>
      </div>
    </div>
  );
};
