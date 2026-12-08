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
    <div className="min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#FBF9F8] to-[#F0F3FF] flex flex-col justify-center pt-16 pb-10 sm:py-10 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="absolute top-5 right-5 z-20 flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
        <Globe className="h-4 w-4 text-[#00512C]" />
        <LanguageToggle />
      </div>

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
          <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] px-6 py-4 text-white flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">
                {t('forgotPasswordTitle')}
              </h3>
              <p className="text-[11px] text-[#95E9B0] mt-0.5">
                {step === 'request' && t('forgotPasswordDesc')}
                {step === 'otp' && `${t('otpPrompt')}${maskedEmail ? ` (${maskedEmail})` : ''}`}
                {step === 'reset' && `${t('newPassword')} & ${t('confirmPassword')}`}
                {step === 'done' && t('passwordSavedMsg')}
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-[#F59E0B] shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('backToLogin')}</span>
            </Link>
          </div>

          <div className="p-6 sm:p-8">
            {error && (
              <div className="mb-5 rounded-md bg-[#FFDAD6] border border-[#BA1A1A]/35 p-3 text-xs text-[#BA1A1A] font-semibold flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#BA1A1A] shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div className="mb-5 rounded-md bg-[#F0F3FF] border border-[#95E9B0] p-3 text-xs text-[#00512C] font-semibold space-y-1">
                <div>{info}</div>
                {devOtp && (
                  <div className="text-[11px] font-medium text-[#0F6B3E]">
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
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#111C2D]">
                    {t('gmailAddress')}
                  </label>
                  <div className="mt-1 relative">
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

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#00512C] hover:bg-[#0F6B3E] transition disabled:opacity-75 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Spinner size="sm" className="text-white" />
                      <span>{isRTL ? 'او ٹی پی بھیجا جا رہا ہے...' : 'Sending OTP...'}</span>
                    </>
                  ) : (
                    t('sendOtp')
                  )}
                </button>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#111C2D]">
                    {t('otpCode')}
                  </label>
                  <div className="mt-1 relative">
                    <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#6F7A70]`}>
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      className={`block w-full ${isRTL ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'} py-2.5 text-sm tracking-widest font-bold border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] bg-white text-[#111C2D]`}
                      placeholder="123456"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#00512C] hover:bg-[#0F6B3E] transition disabled:opacity-75 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Spinner size="sm" className="text-white" />
                      <span>{isRTL ? 'تصدیق ہو رہی ہے...' : 'Verifying OTP...'}</span>
                    </>
                  ) : (
                    t('verifyOtp')
                  )}
                </button>

                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleRequestOtp()}
                    className="text-xs font-semibold text-[#00512C] hover:text-[#0F6B3E] hover:underline cursor-pointer"
                  >
                    {t('resendOtp')}
                  </button>
                </div>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#111C2D]">
                    {t('newPassword')}
                  </label>
                  <div className="mt-1 relative">
                    <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#6F7A70]`}>
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={`block w-full ${isRTL ? 'pr-10 pl-10 text-right' : 'pl-10 pr-10'} py-2.5 text-sm border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] bg-white text-[#111C2D]`}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className={`absolute inset-y-0 ${isRTL ? 'left-0 pl-3' : 'right-0 pr-3'} flex items-center text-[#6F7A70] hover:text-[#00512C] cursor-pointer`}
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#111C2D]">
                    {t('confirmPassword')}
                  </label>
                  <div className="mt-1 relative">
                    <div className={`absolute inset-y-0 ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'} flex items-center pointer-events-none text-[#6F7A70]`}>
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`block w-full ${isRTL ? 'pr-10 pl-10 text-right' : 'pl-10 pr-10'} py-2.5 text-sm border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] bg-white text-[#111C2D]`}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className={`absolute inset-y-0 ${isRTL ? 'left-0 pl-3' : 'right-0 pr-3'} flex items-center text-[#6F7A70] hover:text-[#00512C] cursor-pointer`}
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#00512C] hover:bg-[#0F6B3E] transition disabled:opacity-75 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Spinner size="sm" className="text-white" />
                      <span>{isRTL ? 'پاس ورڈ محفوظ ہو رہا ہے...' : 'Saving Password...'}</span>
                    </>
                  ) : (
                    t('savePassword')
                  )}
                </button>
              </form>
            )}

            {step === 'done' && (
              <div className="text-center space-y-4 py-4">
                <CheckCircle2 className="h-12 w-12 text-[#0F6B3E] mx-auto" />
                <p className="text-sm font-semibold text-[#111C2D]">{t('passwordSavedMsg')}</p>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-semibold text-white bg-[#00512C] hover:bg-[#0F6B3E] transition cursor-pointer"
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
