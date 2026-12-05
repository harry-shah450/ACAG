import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { useAuth } from '../../context/AuthContext';
import { formatPakPhoneInput, isValidPakPhone, PAK_PHONE_ERROR } from '../../utils/phone';
import { Spinner } from '../../components/common/Spinner';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
import { ACAG_MILESTONES, PUNJAB_DIVISIONS } from '../../constants/acag';
import {
  User,
  Layers,
  Bell,
  Lock,
  FileSpreadsheet,
  Check,
} from 'lucide-react';

export const SettingsDashboard = () => {
  const { isRTL } = useLanguage();
  const { user, updateProfile: saveAccountProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'audit' ? 'audit' : 'profile';

  const {
    settings,
    updateProfile,
    updateSecuritySettings,
    updateNotificationSettings,
    auditLogs,
    showToast,
  } = useDashboardData();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [auditPage, setAuditPage] = useState(1);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const buildInitialProfile = (u) => ({
    name: u?.name || `${u?.first_name || ''} ${u?.last_name || ''}`.trim() || u?.username || '',
    username: u?.username || '',
    email: u?.email || '',
    phone: u?.phone || '',
    division: u?.division || 'Lahore',
  });

  const [profileForm, setProfileForm] = useState(() => buildInitialProfile(user));
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [securityForm, setSecurityForm] = useState(settings.security);
  const [securitySaving, setSecuritySaving] = useState(false);
  const [securityError, setSecurityError] = useState('');
  const [notifForm, setNotifForm] = useState(settings.notificationToggles);
  const [notifSaving, setNotifSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setProfileForm(buildInitialProfile(user));
    }
  }, [user]);

  useEffect(() => {
    setSecurityForm(settings.security);
  }, [settings.security]);

  useEffect(() => {
    setNotifForm(settings.notificationToggles);
  }, [settings.notificationToggles]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileError('');
    if (!profileForm.name?.trim()) {
      setProfileError('Full Name is required.');
      return;
    }
    if (profileForm.phone?.trim() && !isValidPakPhone(profileForm.phone)) {
      setProfileError(PAK_PHONE_ERROR);
      return;
    }
    try {
      setProfileSaving(true);
      const payload = {
        name: profileForm.name.trim(),
        username: (profileForm.username || '').trim(),
        email: (profileForm.email || '').trim().toLowerCase(),
        phone: (profileForm.phone || '').trim(),
        division: profileForm.division || 'Lahore',
      };
      const updated = await saveAccountProfile(payload);
      updateProfile({
        name: updated?.name || payload.name,
        email: updated?.email || payload.email || user?.email || '',
        phone: updated?.phone !== undefined ? updated.phone : payload.phone,
      });
      triggerSaveFeedback();
    } catch (err) {
      const details = err?.response?.data?.details;
      const firstErr =
        details && typeof details === 'object'
          ? Object.values(details).flat()[0]
          : null;
      const msg = firstErr || err?.response?.data?.message || err?.message || 'Failed to save profile changes.';
      setProfileError(msg);
      showToast(msg, 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const triggerSaveFeedback = (msg) => {
    setSavedSuccess(true);
    if (msg) showToast(msg);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const settingsTabs = [
    { id: 'profile', label: isRTL ? 'میری پروفائل' : 'My Profile', icon: User },
    { id: 'stages', label: isRTL ? '15 تعمیراتی مراحل' : '15 ACAG Milestones', icon: Layers },
    { id: 'notifications', label: isRTL ? 'اطلاعات کے چینلز' : 'Notification Triggers', icon: Bell },
    { id: 'security', label: isRTL ? 'سیکیورٹی پالیسی' : 'Security & Sessions', icon: Lock },
    { id: 'audit', label: isRTL ? 'آڈٹ لاگز' : 'Audit Logs', icon: FileSpreadsheet },
  ];

  const totalMilestoneWeight = ACAG_MILESTONES.reduce((sum, m) => sum + m.weight, 0);

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">
            {isRTL ? 'سسٹم ترتیبات و پروگرام قواعد' : 'System Settings & Program Rules'}
          </h1>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {isRTL
              ? 'ایڈمن پروفائل، سرکاری 15 تعمیراتی مراحل، سیفٹی و سیکیورٹی پالیسیاں ترتیب دیں'
              : 'Configure administrative profile, 15 official ACAG milestones, HSE rules, and view live DB audit logs'}
          </p>
        </div>

        {savedSuccess && (
          <span className="px-3 py-1.5 rounded-md bg-white text-[#00512C] text-xs font-semibold border border-white flex items-center gap-1.5 shrink-0">
            <Check className="h-3.5 w-3.5 text-[#0F6B3E]" />
            <span>{isRTL ? 'ترتیبات محفوظ ہو گئیں!' : 'Configuration Updated!'}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <div className="md:col-span-3 bg-white rounded-[8px] p-2 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-1">
          {settingsTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-[13px] font-medium transition ${isRTL ? 'text-right' : 'text-left'} cursor-pointer ${
                  isActive
                    ? 'bg-[#00512C] text-white font-semibold'
                    : 'text-[#3F4941] hover:bg-[#FBF9F8] hover:text-[#111C2D]'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-[#3F4941]'} shrink-0`} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="md:col-span-9 space-y-4">
          {activeTab === 'profile' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E8EEFF]">
                <h2 className="text-sm font-bold text-[#111C2D]">
                  {isRTL ? 'صارف پروفائل کی تفصیلات' : 'Administrator Profile Details'}
                </h2>
                <span className="px-2.5 py-0.5 rounded text-[10px] font-semibold bg-[#00512C] text-white">
                  {isRTL ? 'سپر ایڈمنسٹریٹر' : 'Super Administrator'}
                </span>
              </div>

              <form onSubmit={handleProfileSave} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#FBF9F8]">
                  <div className="flex items-center gap-3.5">
                    <div className="h-12 w-12 rounded-full bg-[#00512C] text-white text-base font-bold flex items-center justify-center shrink-0">
                      {(profileForm.name || user?.username || 'U').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#111C2D]">{profileForm.name || user?.username}</h3>
                      <p className="text-xs text-[#6F7A70]">
                        @{user?.username} • Admin • {user?.division || 'Lahore'}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]">
                    {user?.is_active !== false ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {profileError && (
                  <div className="rounded-md bg-[#FFDAD6] border border-[#BA1A1A]/35 p-3 text-xs text-[#BA1A1A] font-semibold">
                    {profileError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-semibold text-[#3F4941] uppercase tracking-wider block mb-1">
                      {isRTL ? 'مکمل نام' : 'Full Name'} <span className="text-[#BA1A1A]">*</span>
                    </label>
                    <input
                      type="text"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      required
                      placeholder="Enter full name"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#3F4941] uppercase tracking-wider block mb-1">
                      {isRTL ? 'رابطہ نمبر' : 'Contact Phone'}
                    </label>
                    <input
                      type="text"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: formatPakPhoneInput(e.target.value) })}
                      maxLength={13}
                      placeholder="+923001234567"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#BFC9BE] rounded-md font-mono font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    />
                    <p className="mt-1 text-[10px] text-[#6F7A70]">Format: +92 followed by 10 digits (e.g. +923001234567)</p>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#3F4941] uppercase tracking-wider block mb-1">
                      {isRTL ? 'صارف نام' : 'Username'}
                    </label>
                    <input
                      type="text"
                      value={profileForm.username}
                      onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
                      required
                      className="w-full px-3 py-2 text-xs border rounded-md font-semibold bg-white border-[#BFC9BE] text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#3F4941] uppercase tracking-wider block mb-1">
                      {isRTL ? 'ای میل ایڈریس' : 'Email Address'}
                    </label>
                    <input
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      required
                      className="w-full px-3 py-2 text-xs border rounded-md font-semibold bg-white border-[#BFC9BE] text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-[#3F4941] uppercase tracking-wider block mb-1">
                      {isRTL ? 'علاقہ / ڈویژن' : 'Territory / Division'}
                    </label>
                    <select
                      value={profileForm.division}
                      onChange={(e) => setProfileForm({ ...profileForm, division: e.target.value })}
                      className="w-full px-3 py-2 text-xs border rounded-md font-semibold bg-white border-[#BFC9BE] text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    >
                      <option value="All Punjab (Apex HQ)">All Punjab (Apex HQ)</option>
                      {PUNJAB_DIVISIONS.map((div) => (
                        <option key={div} value={div}>{div}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="px-4 py-2 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60 flex items-center gap-2"
                  >
                    {profileSaving && <Spinner size="sm" className="!p-0 text-white" />}
                    <span>{profileSaving ? 'Saving...' : (isRTL ? 'پروفائل محفوظ کریں' : 'Save Profile Changes')}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'stages' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E8EEFF]">
                <div>
                  <h2 className="text-sm font-bold text-[#111C2D]">
                    {isRTL ? 'اے سی اے جی کے سرکاری 15 تعمیراتی مراحل اور وزن' : 'Official 15 ACAG Construction Milestones & Fixed Weights'}
                  </h2>
                  <p className="text-xs text-[#6F7A70]">
                    {isRTL
                      ? 'ہر مکان کی مجموعی پیش رفت صرف مکمل شدہ 15 مراحل کے مقررہ وزن سے شمار کی جاتی ہے'
                      : 'House completion progress is calculated strictly as the sum of completed milestone weights across 4 phases'}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]">
                  Total = {totalMilestoneWeight}%
                </span>
              </div>

              <div className="overflow-x-auto w-full min-w-0 rounded-md border border-[#BFC9BE]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                      <th className="py-2.5 px-4 text-center">#</th>
                      <th className={`py-2.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مرحلہ کا نام' : 'Milestone Name'}</th>
                      <th className={`py-2.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'بنیادی مرحلہ (Phase)' : 'Phase'}</th>
                      <th className={`py-2.5 px-4 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'وزن (%)' : 'Weight (%)'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EEFF]">
                    {ACAG_MILESTONES.map((m) => (
                      <tr key={m.no} className="h-[40px] hover:bg-[#F0F3FF] transition">
                        <td className="py-2 px-4 text-center font-mono font-bold text-[#3F4941]">{m.no}</td>
                        <td className="py-2 px-4 font-semibold text-[#111C2D]">{isRTL ? m.urdu : m.name}</td>
                        <td className="py-2 px-4">
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F0F3FF] text-[#3F4941] border border-[#BFC9BE]">
                            {m.phase}
                          </span>
                        </td>
                        <td className={`py-2 px-4 font-mono font-bold text-[#0F6B3E] ${isRTL ? 'text-left' : 'text-right'}`}>
                          {m.weight}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111C2D]">
                  {isRTL ? 'اطلاعات و الرٹس کے چینلز' : 'Notification & Alert Channels'}
                </h2>
                <p className="text-xs text-[#6F7A70]">
                  {isRTL ? 'ای میل اور پورٹل اطلاعات کے خودکار ذرائع' : 'Configure automated notifications for critical field events'}
                </p>
              </div>
              <div className="space-y-3 divide-y divide-[#E8EEFF] text-xs">
                <label className="py-2 flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="font-semibold text-[#111C2D]">{isRTL ? 'شدید سیفٹی خلاف ورزی پر ای میل' : 'Email on Critical Safety Hazard'}</div>
                    <div className="text-[#6F7A70]">{isRTL ? 'سائٹ پر اہم خطرہ درج ہونے پر فوری اطلاع' : 'Notify administrators upon critical site hazard logging'}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(notifForm?.emailAlerts)}
                    disabled={notifSaving}
                    onChange={async (e) => {
                      const next = { ...notifForm, emailAlerts: e.target.checked };
                      setNotifForm(next);
                      try {
                        setNotifSaving(true);
                        await updateNotificationSettings(next);
                        triggerSaveFeedback();
                      } catch (err) {
                        setNotifForm(settings.notificationToggles);
                        showToast(err?.response?.data?.message || 'Failed to update notification trigger.', 'error');
                      } finally {
                        setNotifSaving(false);
                      }
                    }}
                    className="h-4 w-4 rounded accent-[#00512C] cursor-pointer"
                  />
                </label>
                <label className="py-2 flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="font-semibold text-[#111C2D]">{isRTL ? 'مرحلہ منظوری اور حوالگی کی اطلاع' : 'Milestone & Handover Updates'}</div>
                    <div className="text-[#6F7A70]">{isRTL ? 'جائزہ اور حوالگی کی تکمیل پر پورٹل اطلاع' : 'Push notifications on milestone review decisions and handover completion'}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(notifForm?.hazardPushNotifications)}
                    disabled={notifSaving}
                    onChange={async (e) => {
                      const next = { ...notifForm, hazardPushNotifications: e.target.checked };
                      setNotifForm(next);
                      try {
                        setNotifSaving(true);
                        await updateNotificationSettings(next);
                        triggerSaveFeedback();
                      } catch (err) {
                        setNotifForm(settings.notificationToggles);
                        showToast(err?.response?.data?.message || 'Failed to update notification trigger.', 'error');
                      } finally {
                        setNotifSaving(false);
                      }
                    }}
                    className="h-4 w-4 rounded accent-[#00512C] cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111C2D]">
                  {isRTL ? 'سیکیورٹی و سیشن پالیسی' : 'Security & Authentication Policy'}
                </h2>
              </div>

              {securityError && (
                <div className="rounded-md bg-[#FFDAD6] border border-[#BA1A1A]/35 p-3 text-xs text-[#BA1A1A] font-semibold">
                  {securityError}
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSecurityError('');
                  const timeoutNum = Number(securityForm.sessionTimeoutMinutes);
                  const attemptsNum = Number(securityForm.maxFailedAttempts);
                  if (!Number.isInteger(timeoutNum) || timeoutNum < 1 || timeoutNum > 1440) {
                    setSecurityError('Session Inactivity Timeout must be a whole number between 1 and 1440 minutes.');
                    return;
                  }
                  if (!Number.isInteger(attemptsNum) || attemptsNum < 1 || attemptsNum > 20) {
                    setSecurityError('Max Failed Login Attempts must be a whole number between 1 and 20.');
                    return;
                  }
                  try {
                    setSecuritySaving(true);
                    await updateSecuritySettings({
                      sessionTimeoutMinutes: timeoutNum,
                      maxFailedAttempts: attemptsNum,
                    });
                    triggerSaveFeedback();
                  } catch (err) {
                    const details = err?.response?.data?.details;
                    const firstErr =
                      details && typeof details === 'object'
                        ? Object.values(details).flat()[0]
                        : null;
                    const msg = firstErr || err?.response?.data?.message || 'Failed to save security policy.';
                    setSecurityError(msg);
                    showToast(msg, 'error');
                  } finally {
                    setSecuritySaving(false);
                  }
                }}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 bg-[#F0F3FF] rounded-md border border-[#BFC9BE] space-y-1">
                    <label className="font-semibold text-[#111C2D] block">{isRTL ? 'سیشن ٹائم آؤٹ (منٹ)' : 'Session Inactivity Timeout (Minutes)'}</label>
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      value={securityForm.sessionTimeoutMinutes}
                      onChange={(e) => setSecurityForm({ ...securityForm, sessionTimeoutMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    />
                    <p className="text-[10px] text-[#6F7A70]">1–1440 min; automatically signs out idle portal sessions</p>
                  </div>
                  <div className="p-3.5 bg-[#F0F3FF] rounded-md border border-[#BFC9BE] space-y-1">
                    <label className="font-semibold text-[#111C2D] block">{isRTL ? 'ناکامی کی زیادہ سے زیادہ کوششیں' : 'Max Failed Login Attempts'}</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={securityForm.maxFailedAttempts}
                      onChange={(e) => setSecurityForm({ ...securityForm, maxFailedAttempts: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    />
                    <p className="text-[10px] text-[#6F7A70]">1–20 attempts; temporarily locks account for 15 min after exceeding</p>
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={securitySaving}
                    className="px-4 py-2 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60 flex items-center gap-2"
                  >
                    {securitySaving && <Spinner size="sm" className="!p-0 text-white" />}
                    <span>{securitySaving ? 'Saving...' : (isRTL ? 'سیکیورٹی پالیسی محفوظ کریں' : 'Save Security Policy')}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111C2D]">
                  {isRTL ? 'ایڈمنسٹریٹو آڈٹ لاگز' : 'Administrative Audit Trail Logs'}
                </h2>
                <p className="text-xs text-[#6F7A70]">
                  {isRTL ? 'ڈیٹا بیس میں محفوظ تمام کارروائیوں، منظوریوں اور تبدیلیوں کا ریکارڈ' : 'Immutable ledger of actions, approvals, inspections, and rule updates'}
                </p>
              </div>

              <div className="overflow-x-auto w-full min-w-0 rounded-md border border-[#BFC9BE]">
                <table className="w-full table-auto border-collapse text-xs min-w-[700px]">
                  <thead>
                    <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'صارف' : 'User'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'کارروائی' : 'Action'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ماڈیول' : 'Module'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'متعلقہ ریکارڈ' : 'Target ID'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'وقت' : 'Timestamp'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EEFF]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#6F7A70] font-medium">
                          {isRTL ? 'ابھی تک کوئی آڈٹ لاگ ریکارڈ نہیں ہے۔' : 'No audit logs recorded in database yet.'}
                        </td>
                      </tr>
                    ) : (
                      paginateItems(auditLogs, auditPage, DEFAULT_PAGE_SIZE).paginatedItems.map((log) => (
                        <tr key={log.id} className="h-[44px] hover:bg-[#F0F3FF] transition align-middle">
                          <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#111C2D]">{log.user}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap font-medium text-[#111C2D]">{log.action}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-[#3F4941]">{log.module}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#00512C]">{log.houseId}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[#6F7A70]">{log.timestamp}</td>
                          <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]">
                              {log.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <TablePagination
                  totalItems={auditLogs.length}
                  currentPage={paginateItems(auditLogs, auditPage, DEFAULT_PAGE_SIZE).currentPage}
                  onPageChange={setAuditPage}
                  isRTL={isRTL}
                  itemLabel="logs"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
