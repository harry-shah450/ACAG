import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../api/endpoints';
import { useLanguage } from '../context/LanguageContext';
import { LanguageToggle } from '../components/common/LanguageToggle';
import { Spinner } from '../components/common/Spinner';
import { ArrowLeft, CheckCircle2, Globe, Home, KeyRound, Lock, Mail } from 'lucide-react';

const GMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;

export const ForgotPassword = () => {
  const { t, isRTL, language } = useLanguage();
  const navigate = useNavigate();

  const [step, setStep] = useState('request'); // 'request' | 'otp' | 'reset' | 'done'
  const [email, setEmail] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const extractError = (err, fallback) => {
    const data = err?.response?.data;
    if (data?.details && typeof data.details === 'object') {
      const firstKey = Object.keys(data.details)[0];
      const firstVal = data.details[firstKey];
      if (Array.isArray(firstVal) && firstVal.length > 0) return String(firstVal[0]);
      if (typeof firstVal === 'string') return firstVal;
    }
    return data?.message || err?.message || fallback;
  };

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!GMAIL_REGEX.test(cleanEmail)) {
      setError(t('gmailError'));
      return;
    }
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await authApi.forgotPassword({ email: cleanEmail });
      const data = res?.data || {};
      setMaskedEmail(data.email_masked || cleanEmail);
      setDevOtp(data.dev_otp || '');
      setInfo(res?.message || `OTP sent to ${data.email_masked || cleanEmail}.`);
      setStep('otp');
    } catch (err) {
      setError(extractError(err, 'Failed to send OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otp.trim() || otp.trim().length !== 6) {
      setError(t('otpPrompt'));
      return;
    }
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await authApi.verifyOtp({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      const token = res?.data?.reset_token;
      if (!token) {
        throw new Error('Reset token missing.');
      }
      setResetToken(token);
      setStep('reset');
    } catch (err) {
      setError(extractError(err, 'Invalid or expired OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setError(t('passwordMinLength'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('passwordMismatch'));
      return;
    }
    setError('');
    setLoading(true);
    try {
      await authApi.resetPassword({
        email: email.trim().toLowerCase(),
        reset_token: resetToken,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setStep('done');
    } catch (err) {
      setError(extractError(err, 'Failed to update password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-slate-900 flex flex-col justify-center pt-16 pb-10 sm:py-10 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-[#0D5C3A]/30 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="absolute top-6 right-6 z-20 flex items-center gap-2 bg-slate-800/90 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border border-white/10 shadow-lg">
        <Globe className="h-4 w-4 text-emerald-400" />
        <LanguageToggle />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center z-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0D5C3A] text-white shadow-xl shadow-emerald-950/40 border border-emerald-500/30">
          <Home className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-3xl font-black tracking-tight text-white">
          {t('brandTitle')}
        </h2>
        <p className="mt-1 text-xs font-extrabold tracking-widest uppercase text-emerald-300">
          {t('brandSubtitle')}
        </p>
      </div>

      <div className="mt-6 sm:mt-8 sm:mx-auto sm:w-full sm:max-w-xl z-10 px-3 sm:px-4">
        <div className="bg-white/95 backdrop-blur-md py-6 sm:py-8 px-4 sm:px-10 shadow-2xl rounded-3xl border border-white/20">
          <div className="flex items-center justify-between pb-5 mb-5 border-b border-slate-100">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                {t('forgotPasswordTitle')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {step === 'request' && t('forgotPasswordDesc')}
                {step === 'otp' && `${t('otpPrompt')}${maskedEmail ? ` (${maskedEmail})` : ''}`}
                {step === 'reset' && `${t('newPassword')} & ${t('confirmPassword')}`}
                {step === 'done' && t('passwordSavedMsg')}
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D5C3A] hover:text-emerald-700 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('backToLogin')}</span>
            </Link>
          </div>

          {error && (
            <div className="mb-5 rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700 font-bold flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mb-5 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-800 font-bold space-y-1">
              <div>{info}</div>
              {devOtp && (
                <div className="text-[11px] font-semibold text-emerald-700">
                  {language === 'ur'
                    ? `لوکل ڈیو او ٹی پی (SMTP سیٹ نہ ہونے پر): ${devOtp}`
                    : `Local Dev OTP (console mail mode): ${devOtp}`}
                </div>
              )}
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  {t('gmailAddress')}
                </label>
                <div className="mt-1 relative rounded-xl shadow-xs">
                  <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-slate-400`}>
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`block w-full ${isRTL ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'} py-2.5 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0D5C3A] focus:border-[#0D5C3A] bg-slate-50/50`}
                    placeholder="yourname@gmail.com"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 hover:from-orange-700 hover:to-amber-700 shadow-md shadow-orange-500/25 transition disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Spinner size="sm" /> : t('sendOtp')}
              </button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  {t('otpCode')}
                </label>
                <div className="mt-1 relative rounded-xl shadow-xs">
                  <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-slate-400`}>
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    className={`block w-full ${isRTL ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'} py-2.5 text-sm tracking-widest font-bold border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0D5C3A] focus:border-[#0D5C3A] bg-slate-50/50`}
                    placeholder="123456"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 hover:from-orange-700 hover:to-amber-700 shadow-md shadow-orange-500/25 transition disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Spinner size="sm" /> : t('verifyOtp')}
              </button>

              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleRequestOtp()}
                  className="text-xs font-bold text-[#0D5C3A] hover:text-emerald-700 hover:underline cursor-pointer"
                >
                  {t('resendOtp')}
                </button>
              </div>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  {t('newPassword')}
                </label>
                <div className="mt-1 relative rounded-xl shadow-xs">
                  <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-slate-400`}>
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={`block w-full ${isRTL ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'} py-2.5 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0D5C3A] focus:border-[#0D5C3A] bg-slate-50/50`}
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  {t('confirmPassword')}
                </label>
                <div className="mt-1 relative rounded-xl shadow-xs">
                  <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-slate-400`}>
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`block w-full ${isRTL ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'} py-2.5 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0D5C3A] focus:border-[#0D5C3A] bg-slate-50/50`}
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 hover:from-orange-700 hover:to-amber-700 shadow-md shadow-orange-500/25 transition disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Spinner size="sm" /> : t('savePassword')}
              </button>
            </form>
          )}

          {step === 'done' && (
            <div className="text-center space-y-4 py-4">
              <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-slate-800">{t('passwordSavedMsg')}</p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 hover:from-orange-700 hover:to-amber-700 shadow-md shadow-orange-500/25 transition cursor-pointer"
              >
                {t('signIn')}
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 text-center text-xs text-slate-400 font-medium">
          {t('copyright')}
        </div>
      </div>
    </div>
  );
};
