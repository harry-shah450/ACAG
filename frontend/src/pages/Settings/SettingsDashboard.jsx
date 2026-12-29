import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { useAuth } from '../../context/AuthContext';
import { formatPakPhoneInput, isValidPakPhone, PAK_PHONE_ERROR } from '../../utils/phone';
import { backupApi } from '../../api/endpoints';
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
  ShieldCheck,
  Download,
  Upload,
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
    fetchBackendData,
    auditLogs,
    showToast,
  } = useDashboardData();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [auditPage, setAuditPage] = useState(1);
  const [auditCategory, setAuditCategory] = useState('ALL');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [backupDownloading, setBackupDownloading] = useState(false);
  const [backupRestoring, setBackupRestoring] = useState(false);
  const [backupStatusMsg, setBackupStatusMsg] = useState('');
  const [backupErrorMsg, setBackupErrorMsg] = useState('');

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
    { id: 'security', label: isRTL ? 'سیکیورٹی و ڈیٹا بیک اپ' : 'Security & Data Protection', icon: Lock },
    { id: 'audit', label: isRTL ? 'لاگ ان ہسٹری و آڈٹ لاگز' : 'Activity & Login History', icon: FileSpreadsheet },
  ];

  const handleDownloadBackup = async () => {
    setBackupErrorMsg('');
    setBackupStatusMsg('');
    try {
      setBackupDownloading(true);
      const blob = await backupApi.exportBackup();
      const rawBlob = blob instanceof Blob ? blob : new Blob([JSON.stringify(blob, null, 2)], { type: 'application/json' });
      const url = window.URL.createObjectURL(rawBlob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      link.href = url;
      link.setAttribute('download', `acag_secure_backup_${stamp}.json`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setBackupStatusMsg('SHA-256 verified JSON backup downloaded successfully.');
      showToast('Verified backup downloaded.');
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to generate database backup.';
      setBackupErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBackupDownloading(false);
    }
  };

  const handleBackupFileAction = async (file, dryRun = true) => {
    if (!file) return;
    setBackupErrorMsg('');
    setBackupStatusMsg('');
    try {
      setBackupRestoring(true);
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await backupApi.verifyOrRestore({ backup: parsed, dry_run: dryRun });
      const info = res?.data || {};
      if (dryRun) {
        setBackupStatusMsg(
          `Checksum verified cleanly (SHA-256: ${String(info.sha256_checksum || '').slice(0, 16)}...) — ${info.total_records || 0} valid records ready for recovery.`
        );
        showToast('Backup integrity verified.');
      } else {
        setBackupStatusMsg(
          `Recovered ${info.restored_records || 0} record(s) transactionally (SHA-256 verified).`
        );
        showToast('Backup data recovered successfully.');
        if (fetchBackendData) {
          await fetchBackendData();
        }
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Backup verification failed.';
      setBackupErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBackupRestoring(false);
    }
  };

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

              {/* Secure Data Backup & Recovery */}
              <div className="pt-4 border-t border-[#E8EEFF] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#111C2D] flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-[#00512C]" />
                      <span>{isRTL ? 'محفوظ ڈیٹا بیک اپ اور ریکوری' : 'Secure Data Backup & Recovery'}</span>
                    </h3>
                    <p className="text-[11px] text-[#6F7A70]">
                      Download SHA-256 checksummed JSON backups (excluding raw passwords) or verify/recover data transactionally.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={backupDownloading}
                    onClick={handleDownloadBackup}
                    className="px-3.5 py-2 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {backupDownloading ? <Spinner size="sm" className="!p-0 text-white" /> : <Download className="h-3.5 w-3.5" />}
                    <span>{backupDownloading ? 'Preparing...' : 'Download Verified Backup'}</span>
                  </button>
                </div>

                {backupStatusMsg && (
                  <div className="rounded-md bg-[#A1F5BB]/45 border border-[#95E9B0] p-2.5 text-xs text-[#00512C] font-semibold">
                    {backupStatusMsg}
                  </div>
                )}
                {backupErrorMsg && (
                  <div className="rounded-md bg-[#FFDAD6] border border-[#BA1A1A]/35 p-2.5 text-xs text-[#BA1A1A] font-semibold">
                    {backupErrorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="p-3 bg-[#FBF9F8] hover:bg-[#F0F3FF] border border-dashed border-[#BFC9BE] rounded-md flex items-center justify-between gap-2 cursor-pointer transition">
                    <span className="flex items-center gap-2 font-semibold text-[#111C2D]">
                      <Upload className="h-4 w-4 text-[#00512C]" />
                      <span>{backupRestoring ? 'Verifying...' : 'Verify Backup Checksum (Dry Run)'}</span>
                    </span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      disabled={backupRestoring}
                      onChange={(e) => {
                        const file = e.target.files && e.target.files[0];
                        e.target.value = '';
                        handleBackupFileAction(file, true);
                      }}
                      className="hidden"
                    />
                    <span className="text-[10px] font-bold text-[#00512C] bg-[#A1F5BB]/40 px-2 py-0.5 rounded">JSON</span>
                  </label>

                  <label className="p-3 bg-[#FBF9F8] hover:bg-[#F0F3FF] border border-dashed border-[#BFC9BE] rounded-md flex items-center justify-between gap-2 cursor-pointer transition">
                    <span className="flex items-center gap-2 font-semibold text-[#111C2D]">
                      <Upload className="h-4 w-4 text-[#895000]" />
                      <span>{backupRestoring ? 'Recovering...' : 'Recover Data from Verified Backup'}</span>
                    </span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      disabled={backupRestoring}
                      onChange={(e) => {
                        const file = e.target.files && e.target.files[0];
                        e.target.value = '';
                        handleBackupFileAction(file, false);
                      }}
                      className="hidden"
                    />
                    <span className="text-[10px] font-bold text-[#895000] bg-[#FFDCBD] px-2 py-0.5 rounded">Restore</span>
                  </label>
                </div>
              </div>

              {/* Active Security & Infrastructure Protection Matrix */}
              <div className="pt-4 border-t border-[#E8EEFF] space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#111C2D]">
                  Active System & Data Protection Safeguards
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px]">
                  {[
                    { title: 'Database Encryption & Hashing', desc: 'PostgreSQL TLS/SSL transit, PBKDF2 passwords, SHA-256 CNIC hash & hashed OTPs.' },
                    { title: 'Secure File Uploads', desc: '10 MB CSV/XLSX limit, magic-byte validation, formula neutralization & Pillow image verify.' },
                    { title: 'HTTPS / SSL & Headers', desc: 'HSTS, Secure cookies, X-Frame-Options DENY, nosniff & same-origin referrer policy.' },
                    { title: 'CSRF & XSS Defense', desc: 'Django CsrfViewMiddleware, trusted origins, React JSX auto-escaping & zero raw HTML.' },
                    { title: 'SQL Injection Prevention', desc: '100% Django ORM parameterized queries across all 7 backend modules.' },
                    { title: 'API Rate Limiting & RBAC', desc: 'DRF JWT, Anon/User/Auth throttling, brute-force IP burst & Admin-only Web gate.' },
                  ].map((item) => (
                    <div key={item.title} className="p-2.5 rounded-md bg-[#F0F3FF] border border-[#D7E3F9]">
                      <div className="font-bold text-[#00512C]">{item.title}</div>
                      <div className="text-[#3F4941] mt-0.5 leading-snug">{item.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (() => {
            const matchesCategory = (log) => {
              const cat = log.category || 'data_change';
              if (auditCategory === 'ALL') return true;
              if (auditCategory === 'LOGIN') return cat === 'login' || cat === 'logout';
              if (auditCategory === 'FAILED') return cat === 'failed_login' || cat === 'security_lockout';
              if (auditCategory === 'SUSPICIOUS') return cat === 'suspicious_activity';
              if (auditCategory === 'CHANGES') return cat === 'data_change';
              return true;
            };
            const filteredLogs = auditLogs.filter(matchesCategory);
            const loginCount = auditLogs.filter((l) => l.category === 'login').length;
            const failedCount = auditLogs.filter((l) => l.category === 'failed_login' || l.category === 'security_lockout').length;
            const suspiciousCount = auditLogs.filter((l) => l.category === 'suspicious_activity').length;
            const uniqueIps = new Set(auditLogs.map((l) => l.ipAddress).filter((ip) => ip && ip !== '—')).size;

            return (
            <div className="bg-white rounded-[8px] p-5 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111C2D]">
                  {isRTL ? 'صارف کی سرگرمیاں، لاگ ان ہسٹری اور آڈٹ لاگز' : 'User Activity, Login History & Security Logs'}
                </h2>
                <p className="text-xs text-[#6F7A70]">
                  {isRTL ? 'لاگ ان ہسٹری، ناکام لاگ ان کوششیں، مشتبہ سرگرمی، آئی پی ٹریکنگ اور تمام تبدیلیوں کا ریکارڈ' : 'Live monitoring of logins, IP addresses, failed login alerts, suspicious activity, and data changes'}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-2.5 rounded-md bg-[#F0F3FF] border border-[#95E9B0]">
                  <span className="text-[10px] font-semibold uppercase text-[#6F7A70] block">Successful Logins</span>
                  <span className="font-mono font-bold text-base text-[#00512C]">{loginCount}</span>
                </div>
                <div className="p-2.5 rounded-md bg-[#FFDCBD]/45 border border-[#FCD34D]">
                  <span className="text-[10px] font-semibold uppercase text-[#6F7A70] block">Failed / Lockouts</span>
                  <span className="font-mono font-bold text-base text-[#895000]">{failedCount}</span>
                </div>
                <div className="p-2.5 rounded-md bg-[#FFDAD6]/55 border border-[#BA1A1A]/35">
                  <span className="text-[10px] font-semibold uppercase text-[#6F7A70] block">Suspicious Alerts</span>
                  <span className="font-mono font-bold text-base text-[#BA1A1A]">{suspiciousCount}</span>
                </div>
                <div className="p-2.5 rounded-md bg-[#F0F3FF] border border-[#D7E3F9]">
                  <span className="text-[10px] font-semibold uppercase text-[#6F7A70] block">Tracked IPs</span>
                  <span className="font-mono font-bold text-base text-[#111C2D]">{uniqueIps}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-xs">
                {[
                  { id: 'ALL', label: `All (${auditLogs.length})` },
                  { id: 'LOGIN', label: 'Login / Logout' },
                  { id: 'FAILED', label: `Failed / Lockout (${failedCount})` },
                  { id: 'SUSPICIOUS', label: `Suspicious (${suspiciousCount})` },
                  { id: 'CHANGES', label: 'Data Changes' },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setAuditCategory(pill.id);
                      setAuditPage(1);
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                      auditCategory === pill.id
                        ? 'bg-[#00512C] text-white'
                        : 'bg-[#FBF9F8] border border-[#BFC9BE] text-[#3F4941] hover:bg-[#F0F3FF]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto w-full min-w-0 rounded-md border border-[#BFC9BE]">
                <table className="w-full table-auto border-collapse text-xs min-w-[780px]">
                  <thead>
                    <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                      <th className={`py-2.5 px-3.5 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'صارف' : 'User'}</th>
                      <th className={`py-2.5 px-3.5 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'کارروائی' : 'Action'}</th>
                      <th className={`py-2.5 px-3.5 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ماڈیول' : 'Module'}</th>
                      <th className={`py-2.5 px-3.5 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'متعلقہ ریکارڈ' : 'Target / Event'}</th>
                      <th className={`py-2.5 px-3.5 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>IP Address</th>
                      <th className={`py-2.5 px-3.5 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'وقت' : 'Timestamp'}</th>
                      <th className={`py-2.5 px-3.5 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EEFF]">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-[#6F7A70] font-medium">
                          {isRTL ? 'ابھی تک کوئی آڈٹ لاگ ریکارڈ نہیں ہے۔' : 'No activity logs found for this filter.'}
                        </td>
                      </tr>
                    ) : (
                      paginateItems(filteredLogs, auditPage, DEFAULT_PAGE_SIZE).paginatedItems.map((log) => (
                        <tr key={log.id} className="h-[44px] hover:bg-[#F0F3FF] transition align-middle">
                          <td className="py-2.5 px-3.5 whitespace-nowrap font-semibold text-[#111C2D]" title={log.userAgent || ''}>{log.user}</td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap font-medium text-[#111C2D]">{log.action}</td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap text-[#3F4941]">{log.module}</td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap font-mono font-semibold text-[#00512C]">
                            {log.houseId}
                            {log.details && (
                              <span className="block text-[10px] font-sans font-normal text-[#6F7A70]">{log.details}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap font-mono text-[#3F4941]">{log.ipAddress || '—'}</td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap font-mono text-[#6F7A70]">{log.timestamp}</td>
                          <td className={`py-2.5 px-3.5 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                log.status === 'Suspicious' || log.status === 'Locked'
                                  ? 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35'
                                  : log.status === 'Failed'
                                  ? 'bg-[#FFDCBD] text-[#895000] border-[#FCD34D]'
                                  : 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]'
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <TablePagination
                  totalItems={filteredLogs.length}
                  currentPage={paginateItems(filteredLogs, auditPage, DEFAULT_PAGE_SIZE).currentPage}
                  onPageChange={setAuditPage}
                  isRTL={isRTL}
                  itemLabel="logs"
                />
              </div>
            </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
