import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, SESSION_EXPIRED_MSG_KEY } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { BilingualLabel, BilingualTitle } from '../components/common/BilingualLabel';
import { Lock, Mail, Eye, EyeOff } from 'lucide-react';
import { Spinner } from '../components/common/Spinner';

const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export const Login = () => {
  const { login, isAuthenticated } = useAuth();
  const { t, isRTL } = useLanguage();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sessionNotice, setSessionNotice] = useState(() => {
    const msg = sessionStorage.getItem(SESSION_EXPIRED_MSG_KEY) || '';
    if (msg) sessionStorage.removeItem(SESSION_EXPIRED_MSG_KEY);
    return msg;
  });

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
    <div className="min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#FBF9F8] to-[#F0F3FF] flex flex-col justify-center py-10 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center z-10">
        <img
          src="/favicon.svg?v=acag"
          alt="Apni Chhat Apna Ghar"
          className="mx-auto h-14 w-14 rounded-xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] border border-[#0F6B3E]/30"
        />
        <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-[#00512C]">
          {t('brandTitle')}
        </h2>
        <p className="mt-1 text-xs font-bold tracking-widest uppercase text-[#0F6B3E]">
          {t('brandSubtitle')}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-lg z-10 px-3 sm:px-4">
        <div className="bg-white overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.05)] rounded-[16px] border border-[#BFC9BE]/50">
          <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] px-6 py-4 text-white flex items-center justify-between gap-3">
            <BilingualTitle
              en="Government Administrative Sign In"
              ur="سرکاری پورٹل لاگ ان"
              subtitle="Government of Punjab • Official Portal"
            />
          </div>

          <div className="p-6 sm:p-8">
            {sessionNotice && !error && (
              <div className="mb-5 rounded-md bg-[#FFDCBD] border border-[#F59E0B] p-3 text-xs text-[#895000] font-semibold flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#F59E0B] shrink-0" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {error && (
              <div className="mb-5 rounded-md bg-[#FFDAD6] border border-[#BA1A1A]/35 p-3 text-xs text-[#BA1A1A] font-semibold flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#BA1A1A] shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <BilingualLabel en="Email Address" ur="ای میل پتہ" required />
                <div className="relative">
                  <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#6F7A70]`}>
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`block w-full ${isRTL ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'} py-2.5 text-sm border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] bg-white text-[#111C2D]`}
                    placeholder="Enter your Email"
                  />
                </div>
              </div>

              <div>
                <BilingualLabel en="Password" ur="پاس ورڈ" required />
                <div className="relative">
                  <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#6F7A70]`}>
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`block w-full ${isRTL ? 'pr-10 pl-10 text-right' : 'pl-10 pr-10'} py-2.5 text-sm border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] bg-white text-[#111C2D]`}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className={`absolute inset-y-0 ${isRTL ? 'left-0 pl-3' : 'right-0 pr-3'} flex items-center text-[#6F7A70] hover:text-[#00512C] cursor-pointer`}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className={`mt-2 flex ${isRTL ? 'justify-start' : 'justify-end'}`}>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-[#00512C] hover:text-[#0F6B3E] hover:underline transition"
                  >
                    {t('forgotPassword')}
                  </Link>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-[8px] text-sm font-semibold text-white bg-[#00512C] hover:bg-[#0F6B3E] shadow-[0_4px_8px_rgba(0,81,44,0.25)] transition disabled:opacity-75 mt-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Spinner size="sm" className="text-white" />
                    <span>{isRTL ? 'لاگ ان ہو رہا ہے...' : 'Signing in...'}</span>
                  </>
                ) : (
                  t('signIn')
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center text-xs text-[#3F4941] font-medium">
          {t('copyright')}
        </div>
      </div>
    </div>
  );
};
