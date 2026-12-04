import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../api/endpoints';
import { useLanguage } from '../context/LanguageContext';
import { LanguageToggle } from '../components/common/LanguageToggle';
import { Spinner } from '../components/common/Spinner';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Globe, Home, KeyRound, Lock, Mail } from 'lucide-react';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError(t('gmailError'));
      return;
    }
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await authApi.requestForgotPasswordOtp(cleanEmail);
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
      const res = await authApi.verifyForgotPasswordOtp(
        email.trim().toLowerCase(),
        otp.trim()
      );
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
      await authApi.resetPasswordWithToken({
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
    <div className="min-h-screen min-h-[100dvh] bg-[#0F172A] flex flex-col justify-center pt-16 pb-10 sm:py-10 sm:px-6 lg:px-8 relative overflow-hidden">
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
                {t('forgotPasswordTitle')}
              </h3>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                {step === 'request' && t('forgotPasswordDesc')}
                {step === 'otp' && `${t('otpPrompt')}${maskedEmail ? ` (${maskedEmail})` : ''}`}
                {step === 'reset' && `${t('newPassword')} & ${t('confirmPassword')}`}
                {step === 'done' && t('passwordSavedMsg')}
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-[#FBBF24] shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('backToLogin')}</span>
            </Link>
          </div>

          <div className="p-6 sm:p-8">
            {error && (
              <div className="mb-5 rounded-md bg-[#FEE2E2] border border-[#FCA5A5] p-3 text-xs text-[#991B1B] font-semibold flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#B91C1C] shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div className="mb-5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs text-[#064E3B] font-semibold space-y-1">
                <div>{info}</div>
                {devOtp && (
                  <div className="text-[11px] font-medium text-[#15803D]">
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

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#047857] transition disabled:opacity-50 cursor-pointer"
                >
                  {loading ? <Spinner size="sm" /> : t('sendOtp')}
                </button>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                    {t('otpCode')}
                  </label>
                  <div className="mt-1 relative">
                    <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#64748B]`}>
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      className={`block w-full ${isRTL ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'} py-2.5 text-sm tracking-widest font-bold border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white text-[#0F172A]`}
                      placeholder="123456"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#047857] transition disabled:opacity-50 cursor-pointer"
                >
                  {loading ? <Spinner size="sm" /> : t('verifyOtp')}
                </button>

                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleRequestOtp()}
                    className="text-xs font-semibold text-[#064E3B] hover:text-[#047857] hover:underline cursor-pointer"
                  >
                    {t('resendOtp')}
                  </button>
                </div>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                    {t('newPassword')}
                  </label>
                  <div className="mt-1 relative">
                    <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#64748B]`}>
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={`block w-full ${isRTL ? 'pr-10 pl-10 text-right' : 'pl-10 pr-10'} py-2.5 text-sm border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white text-[#0F172A]`}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className={`absolute inset-y-0 ${isRTL ? 'left-0 pl-3' : 'right-0 pr-3'} flex items-center text-[#64748B] hover:text-[#064E3B] cursor-pointer`}
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                    {t('confirmPassword')}
                  </label>
                  <div className="mt-1 relative">
                    <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#64748B]`}>
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`block w-full ${isRTL ? 'pr-10 pl-10 text-right' : 'pl-10 pr-10'} py-2.5 text-sm border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white text-[#0F172A]`}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className={`absolute inset-y-0 ${isRTL ? 'left-0 pl-3' : 'right-0 pr-3'} flex items-center text-[#64748B] hover:text-[#064E3B] cursor-pointer`}
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#047857] transition disabled:opacity-50 cursor-pointer"
                >
                  {loading ? <Spinner size="sm" /> : t('savePassword')}
                </button>
              </form>
            )}

            {step === 'done' && (
              <div className="text-center space-y-4 py-4">
                <CheckCircle2 className="h-12 w-12 text-[#15803D] mx-auto" />
                <p className="text-sm font-semibold text-[#0F172A]">{t('passwordSavedMsg')}</p>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#047857] transition cursor-pointer"
                >
                  {t('signIn')}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 text-center text-xs text-slate-300 font-medium">
          {t('copyright')}
        </div>
      </div>
    </div>
  );
};
