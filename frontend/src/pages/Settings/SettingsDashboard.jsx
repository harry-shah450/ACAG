import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/endpoints';
import { ALL_PAGE_KEYS, DEFAULT_SUB_ADMIN_PAGES, PORTAL_PAGES } from '../../utils/permissions';
import { formatPakPhoneInput, isValidPakPhone, PAK_PHONE_ERROR } from '../../utils/phone';
import { Spinner } from '../../components/common/Spinner';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
import { ACAG_MILESTONES, PUNJAB_DIVISIONS } from '../../constants/acag';
import {
  User,
  Shield,
  Layers,
  ShieldAlert,
  CloudSun,
  Bell,
  Lock,
  FileSpreadsheet,
  Check,
} from 'lucide-react';

export const SettingsDashboard = () => {
  const { isRTL } = useLanguage();
  const { user, isAdmin, isSubAdmin, syncUserFromServer, updateProfile: saveAccountProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'audit' ? 'audit' : 'profile';

  const {
    settings,
    updateProfile,
    updateSafetyRules,
    updateEnvironmentalRules,
    updateSecuritySettings,
    auditLogs,
    showToast,
  } = useDashboardData();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [auditPage, setAuditPage] = useState(1);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [subAdminPages, setSubAdminPages] = useState(DEFAULT_SUB_ADMIN_PAGES);
  const [permLoading, setPermLoading] = useState(false);
  const [permSaving, setPermSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let mounted = true;
    const loadPermissions = async () => {
      try {
        setPermLoading(true);
        const res = await authApi.getRolePermissions();
        const pages = res?.data?.roles?.SUB_ADMIN;
        if (mounted && Array.isArray(pages)) {
          setSubAdminPages(pages);
        }
      } catch (err) {
        console.warn('Could not load role permissions:', err?.message || err);
      } finally {
        if (mounted) setPermLoading(false);
      }
    };
    loadPermissions();
    return () => { mounted = false; };
  }, [isAdmin]);

  const toggleSubAdminPage = (pageKey) => {
    setSubAdminPages((prev) =>
      prev.includes(pageKey) ? prev.filter((k) => k !== pageKey) : [...prev, pageKey]
    );
  };

  const handleSaveRolePermissions = async () => {
    try {
      setPermSaving(true);
      await authApi.updateRolePermissions({ allowed_pages: subAdminPages });
      await syncUserFromServer();
      triggerSaveFeedback('Sub-Admin page permissions saved.');
    } catch (err) {
      console.error('Failed to save permissions:', err);
      showToast(err?.response?.data?.message || 'Failed to save role permissions.', 'error');
    } finally {
      setPermSaving(false);
    }
  };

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
  const [safetyForm, setSafetyForm] = useState(settings.safetyRules);
  const [envForm, setEnvForm] = useState(settings.environmentalRules);
  const [securityForm, setSecurityForm] = useState(settings.security);

  useEffect(() => {
    if (user) {
      setProfileForm(buildInitialProfile(user));
    }
  }, [user]);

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
      const payload = isSubAdmin
        ? {
            name: profileForm.name.trim(),
            phone: (profileForm.phone || '').trim(),
          }
        : {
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
    ...(isAdmin ? [{ id: 'roles', label: isRTL ? 'کردار و اختیارات' : 'Roles & Permissions', icon: Shield }] : []),
    { id: 'stages', label: isRTL ? '15 تعمیراتی مراحل' : '15 ACAG Milestones', icon: Layers },
    { id: 'safety', label: isRTL ? 'سیفٹی و پی پی ای قواعد' : 'Safety Rules & PPE', icon: ShieldAlert },
    { id: 'environmental', label: isRTL ? 'ماحولیاتی قواعد' : 'Environmental Rules', icon: CloudSun },
    { id: 'notifications', label: isRTL ? 'اطلاعات کے چینلز' : 'Notification Triggers', icon: Bell },
    { id: 'security', label: isRTL ? 'سیکیورٹی پالیسی' : 'Security & Sessions', icon: Lock },
    { id: 'audit', label: isRTL ? 'آڈٹ لاگز' : 'Audit Logs', icon: FileSpreadsheet },
  ];

  const totalMilestoneWeight = ACAG_MILESTONES.reduce((sum, m) => sum + m.weight, 0);

  return (
    <div className="space-y-4">
      <div className="bg-[#064E3B] rounded-[8px] px-5 py-3.5 border border-[#047857] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">
            {isRTL ? 'سسٹم ترتیبات و پروگرام قواعد' : 'System Settings & Program Rules'}
          </h1>
          <p className="text-xs text-emerald-100/90 mt-0.5">
            {isRTL
              ? 'ایڈمن پروفائل، سب ایڈمن اختیارات، سرکاری 15 تعمیراتی مراحل، سیفٹی و سیکیورٹی پالیسیاں ترتیب دیں'
              : 'Configure administrative profile, role permissions, 15 official ACAG milestones, HSE rules, and view live DB audit logs'}
          </p>
        </div>

        {savedSuccess && (
          <span className="px-3 py-1.5 rounded-md bg-white text-[#064E3B] text-xs font-semibold border border-white flex items-center gap-1.5 shrink-0">
            <Check className="h-3.5 w-3.5 text-[#15803D]" />
            <span>{isRTL ? 'ترتیبات محفوظ ہو گئیں!' : 'Configuration Updated!'}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <div className="md:col-span-3 bg-white rounded-[8px] p-2 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-1">
          {settingsTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-[13px] font-medium transition ${isRTL ? 'text-right' : 'text-left'} cursor-pointer ${
                  isActive
                    ? 'bg-[#064E3B] text-white font-semibold'
                    : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-[#475569]'} shrink-0`} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="md:col-span-9 space-y-4">
          {activeTab === 'profile' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {isRTL ? 'صارف پروفائل کی تفصیلات' : 'User Profile Details'}
                </h2>
                <span className={`px-2.5 py-0.5 rounded text-[10px] font-semibold ${isAdmin ? 'bg-[#064E3B] text-white' : 'bg-[#DCFCE7] text-[#166534] border border-[#A7F3D0]'}`}>
                  {isAdmin
                    ? (isRTL ? 'سپر ایڈمنسٹریٹر' : 'Super Administrator')
                    : (isRTL ? 'سب ایڈمن' : 'Sub-Admin')}
                </span>
              </div>

              <form onSubmit={handleProfileSave} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#F1F5F9]">
                  <div className="flex items-center gap-3.5">
                    <div className="h-12 w-12 rounded-full bg-[#064E3B] text-white text-base font-bold flex items-center justify-center shrink-0">
                      {(profileForm.name || user?.username || 'U').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">{profileForm.name || user?.username}</h3>
                      <p className="text-xs text-[#64748B]">
                        @{user?.username} • {isAdmin ? 'Admin' : 'Sub-Admin'} • {user?.division || 'Lahore'}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#DCFCE7] text-[#166534] border border-[#A7F3D0]">
                    {user?.is_active !== false ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {profileError && (
                  <div className="rounded-md bg-[#FEE2E2] border border-[#FCA5A5] p-3 text-xs text-[#991B1B] font-semibold">
                    {profileError}
                  </div>
                )}

                {isSubAdmin && (
                  <div className="rounded-md bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-2 text-[11px] text-[#475569] font-medium">
                    {isRTL
                      ? 'سب ایڈمن صارفین اپنا نام اور فون نمبر تبدیل کر سکتے ہیں، لیکن ای میل اور صارف نام تبدیل نہیں کر سکتے۔'
                      : 'Sub-Admin accounts can update their Full Name and Contact Phone. Email and Username are locked and cannot be changed.'}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider block mb-1">
                      {isRTL ? 'مکمل نام' : 'Full Name'} <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      type="text"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      required
                      placeholder="Enter full name"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider block mb-1">
                      {isRTL ? 'رابطہ نمبر' : 'Contact Phone'}
                    </label>
                    <input
                      type="text"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: formatPakPhoneInput(e.target.value) })}
                      maxLength={13}
                      placeholder="+923001234567"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md font-mono font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                    />
                    <p className="mt-1 text-[10px] text-[#64748B]">Format: +92 followed by 10 digits (e.g. +923001234567)</p>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider block mb-1">
                      {isRTL ? 'صارف نام' : 'Username'} {isSubAdmin && <span className="text-[10px] normal-case text-[#64748B]">(Locked)</span>}
                    </label>
                    <input
                      type="text"
                      value={profileForm.username}
                      onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
                      disabled={isSubAdmin}
                      required
                      className={`w-full px-3 py-2 text-xs border rounded-md font-semibold ${
                        isSubAdmin
                          ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] cursor-not-allowed'
                          : 'bg-white border-[#CBD5E1] text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider block mb-1">
                      {isRTL ? 'ای میل ایڈریس' : 'Email Address'} {isSubAdmin && <span className="text-[10px] normal-case text-[#64748B]">(Locked)</span>}
                    </label>
                    <input
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      disabled={isSubAdmin}
                      required
                      className={`w-full px-3 py-2 text-xs border rounded-md font-semibold ${
                        isSubAdmin
                          ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] cursor-not-allowed'
                          : 'bg-white border-[#CBD5E1] text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]'
                      }`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider block mb-1">
                      {isRTL ? 'علاقہ / ڈویژن' : 'Territory / Division'}
                    </label>
                    <select
                      value={profileForm.division}
                      onChange={(e) => setProfileForm({ ...profileForm, division: e.target.value })}
                      disabled={isSubAdmin}
                      className={`w-full px-3 py-2 text-xs border rounded-md font-semibold ${
                        isSubAdmin
                          ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] cursor-not-allowed'
                          : 'bg-white border-[#CBD5E1] text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]'
                      }`}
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
                    className="px-4 py-2 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60 flex items-center gap-2"
                  >
                    {profileSaving && <Spinner size="sm" className="!p-0 text-white" />}
                    <span>{profileSaving ? 'Saving...' : (isRTL ? 'پروفائل محفوظ کریں' : 'Save Profile Changes')}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'roles' && isAdmin && (
            <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    {isRTL ? 'سب ایڈمن (Sub-Admin) کے صفحات اور رسائی کے حقوق' : 'Sub-Admin Portal Page Visibility & Access Rights'}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {isRTL
                      ? 'منتخب کریں کہ سب ایڈمن صارفین ڈیش بورڈ میں کون سے صفحات دیکھ سکتے ہیں'
                      : 'Choose which dashboard modules Sub-Admin accounts can access in real time'}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded text-[11px] font-semibold bg-[#DCFCE7] text-[#166534] border border-[#A7F3D0] self-start">
                  {subAdminPages.length} / {ALL_PAGE_KEYS.length} {isRTL ? 'صفحات منتخب' : 'Pages Enabled'}
                </span>
              </div>

              {permLoading ? (
                <Spinner
                  size="sm"
                  message={isRTL ? 'اجازتیں لوڈ ہو رہی ہیں...' : 'Loading saved permissions...'}
                  className="py-8"
                />
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 bg-[#F8FAFC] p-3 rounded-md border border-[#CBD5E1]">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {isRTL ? 'سب ایڈمن کے لیے فوری انتخاب:' : 'Quick Toggle for Sub-Admin Role:'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSubAdminPages([...ALL_PAGE_KEYS])}
                        className="px-3 py-1 rounded-md bg-white border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#ECFDF5] hover:border-[#064E3B] cursor-pointer"
                      >
                        {isRTL ? 'تمام منتخب کریں' : 'Select All'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubAdminPages([])}
                        className="px-3 py-1 rounded-md bg-white border border-[#FCA5A5] text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                      >
                        {isRTL ? 'تمام صاف کریں' : 'Clear All'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {PORTAL_PAGES.map((page) => {
                      const checked = subAdminPages.includes(page.key);
                      return (
                        <label
                          key={page.key}
                          className={`flex items-center justify-between gap-2 p-3 rounded-md border text-xs font-semibold transition cursor-pointer ${
                            checked
                              ? 'bg-[#ECFDF5] border-[#064E3B] text-[#064E3B]'
                              : 'bg-white border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="truncate">
                            <span className="block truncate">{isRTL ? (page.labelUr || page.label) : page.label}</span>
                            <span className="text-[10px] font-mono text-[#64748B]">{page.path}</span>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSubAdminPage(page.key)}
                            className="h-4 w-4 rounded accent-[#064E3B] cursor-pointer shrink-0"
                          />
                        </label>
                      );
                    })}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveRolePermissions}
                      disabled={permSaving}
                      className="px-4 py-2 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                    >
                      {permSaving
                        ? (isRTL ? 'محفوظ ہو رہا ہے...' : 'Saving Permissions...')
                        : (isRTL ? 'سب ایڈمن اختیارات محفوظ کریں' : 'Save Sub-Admin Permissions')}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'stages' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    {isRTL ? 'اے سی اے جی کے سرکاری 15 تعمیراتی مراحل اور وزن' : 'Official 15 ACAG Construction Milestones & Fixed Weights'}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {isRTL
                      ? 'ہر مکان کی مجموعی پیش رفت صرف مکمل شدہ 15 مراحل کے مقررہ وزن سے شمار کی جاتی ہے'
                      : 'House completion progress is calculated strictly as the sum of completed milestone weights across 4 phases'}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-[#DCFCE7] text-[#166534] border border-[#A7F3D0]">
                  Total = {totalMilestoneWeight}%
                </span>
              </div>

              <div className="overflow-x-auto w-full min-w-0 rounded-md border border-[#CBD5E1]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#064E3B] text-white text-[11px] font-semibold uppercase tracking-wider">
                      <th className="py-2.5 px-4 text-center">#</th>
                      <th className={`py-2.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مرحلہ کا نام' : 'Milestone Name'}</th>
                      <th className={`py-2.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'بنیادی مرحلہ (Phase)' : 'Phase'}</th>
                      <th className={`py-2.5 px-4 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'وزن (%)' : 'Weight (%)'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {ACAG_MILESTONES.map((m) => (
                      <tr key={m.no} className="h-[40px] hover:bg-[#ECFDF5] transition">
                        <td className="py-2 px-4 text-center font-mono font-bold text-[#475569]">{m.no}</td>
                        <td className="py-2 px-4 font-semibold text-[#0F172A]">{isRTL ? m.urdu : m.name}</td>
                        <td className="py-2 px-4">
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F8FAFC] text-[#334155] border border-[#CBD5E1]">
                            {m.phase}
                          </span>
                        </td>
                        <td className={`py-2 px-4 font-mono font-bold text-[#15803D] ${isRTL ? 'text-left' : 'text-right'}`}>
                          {m.weight}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'safety' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {isRTL ? 'سائٹ سیفٹی و حفاظتی قواعد (HSE)' : 'Field HSE Compliance & Safety Rules'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {isRTL ? 'لازمی حفاظتی سامان اور تعمیراتی حدود کے ضوابط' : 'Enforce mandatory PPE and hazard rectification time windows'}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateSafetyRules(safetyForm);
                  triggerSaveFeedback();
                }}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 bg-[#F8FAFC] rounded-md border border-[#CBD5E1] space-y-1">
                    <label className="font-semibold text-[#0F172A] block">{isRTL ? 'اصلاح کی زیادہ سے زیادہ مہلت (گھنٹے)' : 'Max Resolution Window (Hours)'}</label>
                    <input
                      type="number"
                      value={safetyForm.maxResolutionHours}
                      onChange={(e) => setSafetyForm({ ...safetyForm, maxResolutionHours: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-md font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                    />
                  </div>
                  <div className="p-3.5 bg-[#F8FAFC] rounded-md border border-[#CBD5E1] space-y-1">
                    <label className="font-semibold text-[#0F172A] block">{isRTL ? 'شدید خلاف ورزی پر کارروائی' : 'Critical Violation Action'}</label>
                    <input
                      type="text"
                      value={safetyForm.zeroTolerancePenalty}
                      onChange={(e) => setSafetyForm({ ...safetyForm, zeroTolerancePenalty: e.target.value })}
                      className="w-full px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-md font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer">
                    {isRTL ? 'سیفٹی قواعد محفوظ کریں' : 'Save Safety Rules'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'environmental' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {isRTL ? 'ماحولیاتی و موسمی قواعد' : 'Environmental & Weather Threshold Rules'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {isRTL ? 'درجہ حرارت اور ایئر کوالٹی کی حدود متعین کریں' : 'Set heatwave temperature and air quality threshold limits'}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateEnvironmentalRules(envForm);
                  triggerSaveFeedback();
                }}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 bg-[#F8FAFC] rounded-md border border-[#CBD5E1] space-y-1">
                    <label className="font-semibold text-[#0F172A] block">{isRTL ? 'گرمی الرٹ کی حد (°C)' : 'Heatwave Alert Threshold (°C)'}</label>
                    <input
                      type="number"
                      value={envForm.heatwaveThresholdC}
                      onChange={(e) => setEnvForm({ ...envForm, heatwaveThresholdC: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-md font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                    />
                  </div>
                  <div className="p-3.5 bg-[#F8FAFC] rounded-md border border-[#CBD5E1] space-y-1">
                    <label className="font-semibold text-[#0F172A] block">{isRTL ? 'فضائی آلودگی حد (AQI)' : 'Air Quality Index Alert Limit'}</label>
                    <input
                      type="number"
                      value={envForm.aqiAlertLimit}
                      onChange={(e) => setEnvForm({ ...envForm, aqiAlertLimit: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-md font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer">
                    {isRTL ? 'ماحولیاتی قواعد محفوظ کریں' : 'Save Environmental Rules'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {isRTL ? 'اطلاعات و الرٹس کے چینلز' : 'Notification & Alert Channels'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {isRTL ? 'ای میل اور پورٹل اطلاعات کے خودکار ذرائع' : 'Configure automated notifications for critical field events'}
                </p>
              </div>
              <div className="space-y-3 divide-y divide-[#E2E8F0] text-xs">
                <div className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#0F172A]">{isRTL ? 'شدید سیفٹی خلاف ورزی پر ای میل' : 'Email on Critical Safety Hazard'}</div>
                    <div className="text-[#64748B]">{isRTL ? 'سائٹ پر اہم خطرہ درج ہونے پر فوری اطلاع' : 'Notify administrators upon critical site hazard logging'}</div>
                  </div>
                  <input type="checkbox" defaultChecked className="h-4 w-4 rounded accent-[#064E3B]" />
                </div>
                <div className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#0F172A]">{isRTL ? 'مرحلہ منظوری اور حوالگی کی اطلاع' : 'Milestone & Handover Updates'}</div>
                    <div className="text-[#64748B]">{isRTL ? 'جائزہ اور حوالگی کی تکمیل پر پورٹل اطلاع' : 'Push notifications on milestone review decisions and handover completion'}</div>
                  </div>
                  <input type="checkbox" defaultChecked className="h-4 w-4 rounded accent-[#064E3B]" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {isRTL ? 'سیکیورٹی و سیشن پالیسی' : 'Security & Authentication Policy'}
                </h2>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateSecuritySettings(securityForm);
                  triggerSaveFeedback();
                }}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 bg-[#F8FAFC] rounded-md border border-[#CBD5E1] space-y-1">
                    <label className="font-semibold text-[#0F172A] block">{isRTL ? 'سیشن ٹائم آؤٹ (منٹ)' : 'Session Inactivity Timeout (Minutes)'}</label>
                    <input
                      type="number"
                      value={securityForm.sessionTimeoutMinutes}
                      onChange={(e) => setSecurityForm({ ...securityForm, sessionTimeoutMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-md font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                    />
                  </div>
                  <div className="p-3.5 bg-[#F8FAFC] rounded-md border border-[#CBD5E1] space-y-1">
                    <label className="font-semibold text-[#0F172A] block">{isRTL ? 'ناکامی کی زیادہ سے زیادہ کوششیں' : 'Max Failed Login Attempts'}</label>
                    <input
                      type="number"
                      value={securityForm.maxFailedAttempts}
                      onChange={(e) => setSecurityForm({ ...securityForm, maxFailedAttempts: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-md font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer">
                    {isRTL ? 'سیکیورٹی پالیسی محفوظ کریں' : 'Save Security Policy'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {isRTL ? 'ایڈمنسٹریٹو آڈٹ لاگز' : 'Administrative Audit Trail Logs'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {isRTL ? 'ڈیٹا بیس میں محفوظ تمام کارروائیوں، منظوریوں اور تبدیلیوں کا ریکارڈ' : 'Immutable ledger of actions, approvals, inspections, and rule updates'}
                </p>
              </div>

              <div className="overflow-x-auto w-full min-w-0 rounded-md border border-[#CBD5E1]">
                <table className="w-full table-auto border-collapse text-xs min-w-[700px]">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#064E3B] text-white text-[11px] font-semibold uppercase tracking-wider">
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'صارف' : 'User'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'کارروائی' : 'Action'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ماڈیول' : 'Module'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'متعلقہ ریکارڈ' : 'Target ID'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'وقت' : 'Timestamp'}</th>
                      <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#64748B] font-medium">
                          {isRTL ? 'ابھی تک کوئی آڈٹ لاگ ریکارڈ نہیں ہے۔' : 'No audit logs recorded in database yet.'}
                        </td>
                      </tr>
                    ) : (
                      paginateItems(auditLogs, auditPage, DEFAULT_PAGE_SIZE).paginatedItems.map((log) => (
                        <tr key={log.id} className="h-[44px] hover:bg-[#ECFDF5] transition align-middle">
                          <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#0F172A]">{log.user}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap font-medium text-[#0F172A]">{log.action}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-[#475569]">{log.module}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#064E3B]">{log.houseId}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[#64748B]">{log.timestamp}</td>
                          <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#DCFCE7] text-[#166534] border border-[#A7F3D0]">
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
