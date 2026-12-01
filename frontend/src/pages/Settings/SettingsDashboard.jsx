import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/endpoints';
import { ALL_PAGE_KEYS, DEFAULT_SUB_ADMIN_PAGES, PORTAL_PAGES } from '../../utils/permissions';
import { ACAG_MILESTONES } from '../../constants/acag';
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
  const { isAdmin, syncUserFromServer } = useAuth();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'audit' ? 'audit' : 'profile';

  const {
    settings,
    updateProfile,
    updateSafetyRules,
    updateEnvironmentalRules,
    updateSecuritySettings,
    auditLogs,
  } = useDashboardData();

  const [activeTab, setActiveTab] = useState(initialTab);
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
      triggerSaveFeedback();
    } catch (err) {
      console.error('Failed to save permissions:', err);
    } finally {
      setPermSaving(false);
    }
  };

  const [profileForm, setProfileForm] = useState(settings.profile);
  const [safetyForm, setSafetyForm] = useState(settings.safetyRules);
  const [envForm, setEnvForm] = useState(settings.environmentalRules);
  const [securityForm, setSecurityForm] = useState(settings.security);

  const triggerSaveFeedback = () => {
    setSavedSuccess(true);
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            {isRTL ? 'سسٹم ترتیبات و پروگرام قواعد' : 'System Settings & Program Rules'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRTL
              ? 'ایڈمن پروفائل، سب ایڈمن اختیارات، سرکاری 15 تعمیراتی مراحل، سیفٹی و سیکیورٹی پالیسیاں ترتیب دیں'
              : 'Configure administrative profile, role permissions, 15 official ACAG milestones, HSE rules, and view live DB audit logs'}
          </p>
        </div>

        {savedSuccess && (
          <span className="px-3.5 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-300 flex items-center gap-1.5 animate-in fade-in">
            <Check className="h-4 w-4 text-emerald-600" />
            <span>{isRTL ? 'ترتیبات محفوظ ہو گئیں!' : 'Configuration Updated!'}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-3 bg-white rounded-3xl p-2.5 border border-slate-200 shadow-2xs space-y-1">
          {settingsTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${isRTL ? 'text-right' : 'text-left'} cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 text-white shadow-md shadow-orange-500/20 font-extrabold'
                    : 'text-slate-600 hover:bg-orange-50/70 hover:text-orange-950'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'} shrink-0`} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="md:col-span-9 space-y-6">
          {activeTab === 'profile' && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-sm font-black text-slate-900">
                  {isRTL ? 'ایڈمنسٹریٹر پروفائل کی تفصیلات' : 'Administrator Profile Details'}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800">
                  {isRTL ? 'سپر ایڈمنسٹریٹر' : 'Super Administrator'}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateProfile(profileForm);
                  triggerSaveFeedback();
                }}
                className="space-y-4"
              >
                <div className="flex items-center gap-4 pb-2">
                  <div className="h-14 w-14 rounded-full bg-gradient-to-br from-orange-600 to-amber-600 text-white text-lg font-black flex items-center justify-center ring-2 ring-orange-300 shrink-0">
                    {(profileForm.name || 'MA').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-slate-900">{profileForm.name}</h3>
                    <p className="text-[11px] text-slate-500">{profileForm.designation}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                      {isRTL ? 'مکمل نام' : 'Full Name'}
                    </label>
                    <input
                      type="text"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      required
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                      {isRTL ? 'سرکاری ای میل' : 'Official Email'}
                    </label>
                    <input
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      required
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                      {isRTL ? 'رابطہ نمبر' : 'Contact Phone'}
                    </label>
                    <input
                      type="text"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      required
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                      {isRTL ? 'محکمہ' : 'Department'}
                    </label>
                    <input
                      type="text"
                      value={profileForm.department}
                      onChange={(e) => setProfileForm({ ...profileForm, department: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer">
                    {isRTL ? 'پروفائل محفوظ کریں' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'roles' && isAdmin && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-black text-slate-900">
                    {isRTL ? 'سب ایڈمن (Sub-Admin) کے صفحات اور رسائی کے حقوق' : 'Sub-Admin Portal Page Visibility & Access Rights'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isRTL
                      ? 'منتخب کریں کہ سب ایڈمن صارفین ڈیش بورڈ میں کون سے صفحات دیکھ سکتے ہیں'
                      : 'Choose which dashboard modules Sub-Admin accounts can access in real time'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200 self-start">
                  {subAdminPages.length} / {ALL_PAGE_KEYS.length} {isRTL ? 'صفحات منتخب' : 'Pages Enabled'}
                </span>
              </div>

              {permLoading ? (
                <div className="py-8 text-center text-xs text-slate-400 font-bold">
                  {isRTL ? 'اجازتیں لوڈ ہو رہی ہیں...' : 'Loading saved permissions...'}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200/70">
                    <span className="text-xs font-bold text-slate-700">
                      {isRTL ? 'سب ایڈمن کے لیے فوری انتخاب:' : 'Quick Toggle for Sub-Admin Role:'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSubAdminPages([...ALL_PAGE_KEYS])}
                        className="px-3 py-1 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {isRTL ? 'تمام منتخب کریں' : 'Select All'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubAdminPages([])}
                        className="px-3 py-1 rounded-xl bg-white border border-slate-200 text-xs font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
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
                          className={`flex items-center justify-between gap-2 p-3 rounded-2xl border text-xs font-bold transition cursor-pointer ${
                            checked
                              ? 'bg-orange-50/70 border-orange-300 text-orange-950'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="truncate">
                            <span className="block truncate">{isRTL ? (page.labelUr || page.label) : page.label}</span>
                            <span className="text-[10px] font-mono text-slate-400">{page.path}</span>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSubAdminPage(page.key)}
                            className="h-4 w-4 rounded accent-orange-600 cursor-pointer shrink-0"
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
                      className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer disabled:opacity-60"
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
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-black text-slate-900">
                    {isRTL ? 'اے سی اے جی کے سرکاری 15 تعمیراتی مراحل اور وزن' : 'Official 15 ACAG Construction Milestones & Fixed Weights'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isRTL
                      ? 'ہر مکان کی مجموعی پیش رفت صرف مکمل شدہ 15 مراحل کے مقررہ وزن سے شمار کی جاتی ہے'
                      : 'House completion progress is calculated strictly as the sum of completed milestone weights across 4 phases'}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Total = {totalMilestoneWeight}%
                </span>
              </div>

              <div className="overflow-x-auto w-full min-w-0">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-extrabold uppercase">
                      <th className="py-3 px-4 text-center">#</th>
                      <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مرحلہ کا نام' : 'Milestone Name'}</th>
                      <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'بنیادی مرحلہ (Phase)' : 'Phase'}</th>
                      <th className={`py-3 px-4 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'وزن (%)' : 'Weight (%)'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ACAG_MILESTONES.map((m) => (
                      <tr key={m.no} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 text-center font-mono font-black text-slate-600">{m.no}</td>
                        <td className="py-3 px-4 font-bold text-slate-900">{isRTL ? m.urdu : m.name}</td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-700 border border-slate-200">
                            {m.phase}
                          </span>
                        </td>
                        <td className={`py-3 px-4 font-mono font-black text-emerald-700 ${isRTL ? 'text-left' : 'text-right'}`}>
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
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-5">
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {isRTL ? 'سائٹ سیفٹی و حفاظتی قواعد (HSE)' : 'Field HSE Compliance & Safety Rules'}
                </h2>
                <p className="text-xs text-slate-500">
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
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                    <label className="font-bold text-slate-800 block">{isRTL ? 'اصلاح کی زیادہ سے زیادہ مہلت (گھنٹے)' : 'Max Resolution Window (Hours)'}</label>
                    <input
                      type="number"
                      value={safetyForm.maxResolutionHours}
                      onChange={(e) => setSafetyForm({ ...safetyForm, maxResolutionHours: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border rounded-xl font-bold"
                    />
                  </div>
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                    <label className="font-bold text-slate-800 block">{isRTL ? 'شدید خلاف ورزی پر کارروائی' : 'Critical Violation Action'}</label>
                    <input
                      type="text"
                      value={safetyForm.zeroTolerancePenalty}
                      onChange={(e) => setSafetyForm({ ...safetyForm, zeroTolerancePenalty: e.target.value })}
                      className="w-full px-3 py-1.5 bg-white border rounded-xl font-bold"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer">
                    {isRTL ? 'سیفٹی قواعد محفوظ کریں' : 'Save Safety Rules'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'environmental' && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-5">
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {isRTL ? 'ماحولیاتی و موسمی قواعد' : 'Environmental & Weather Threshold Rules'}
                </h2>
                <p className="text-xs text-slate-500">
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
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                    <label className="font-bold text-slate-800 block">{isRTL ? 'گرمی الرٹ کی حد (°C)' : 'Heatwave Alert Threshold (°C)'}</label>
                    <input
                      type="number"
                      value={envForm.heatwaveThresholdC}
                      onChange={(e) => setEnvForm({ ...envForm, heatwaveThresholdC: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border rounded-xl font-bold"
                    />
                  </div>
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                    <label className="font-bold text-slate-800 block">{isRTL ? 'فضائی آلودگی حد (AQI)' : 'Air Quality Index Alert Limit'}</label>
                    <input
                      type="number"
                      value={envForm.aqiAlertLimit}
                      onChange={(e) => setEnvForm({ ...envForm, aqiAlertLimit: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border rounded-xl font-bold"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer">
                    {isRTL ? 'ماحولیاتی قواعد محفوظ کریں' : 'Save Environmental Rules'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-4">
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {isRTL ? 'اطلاعات و الرٹس کے چینلز' : 'Notification & Alert Channels'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isRTL ? 'ای میل اور پورٹل اطلاعات کے خودکار ذرائع' : 'Configure automated notifications for critical field events'}
                </p>
              </div>
              <div className="space-y-3 divide-y divide-slate-100 text-xs">
                <div className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-black text-slate-900">{isRTL ? 'شدید سیفٹی خلاف ورزی پر ای میل' : 'Email on Critical Safety Hazard'}</div>
                    <div className="text-slate-500">{isRTL ? 'سائٹ پر اہم خطرہ درج ہونے پر فوری اطلاع' : 'Notify administrators upon critical site hazard logging'}</div>
                  </div>
                  <input type="checkbox" defaultChecked className="h-4 w-4 rounded accent-orange-600" />
                </div>
                <div className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-black text-slate-900">{isRTL ? 'مرحلہ منظوری اور حوالگی کی اطلاع' : 'Milestone & Handover Updates'}</div>
                    <div className="text-slate-500">{isRTL ? 'جائزہ اور حوالگی کی تکمیل پر پورٹل اطلاع' : 'Push notifications on milestone review decisions and handover completion'}</div>
                  </div>
                  <input type="checkbox" defaultChecked className="h-4 w-4 rounded accent-orange-600" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-5">
              <div>
                <h2 className="text-sm font-black text-slate-900">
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
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                    <label className="font-bold text-slate-800 block">{isRTL ? 'سیشن ٹائم آؤٹ (منٹ)' : 'Session Inactivity Timeout (Minutes)'}</label>
                    <input
                      type="number"
                      value={securityForm.sessionTimeoutMinutes}
                      onChange={(e) => setSecurityForm({ ...securityForm, sessionTimeoutMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border rounded-xl font-bold"
                    />
                  </div>
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                    <label className="font-bold text-slate-800 block">{isRTL ? 'ناکامی کی زیادہ سے زیادہ کوششیں' : 'Max Failed Login Attempts'}</label>
                    <input
                      type="number"
                      value={securityForm.maxFailedAttempts}
                      onChange={(e) => setSecurityForm({ ...securityForm, maxFailedAttempts: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-white border rounded-xl font-bold"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer">
                    {isRTL ? 'سیکیورٹی پالیسی محفوظ کریں' : 'Save Security Policy'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-4">
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {isRTL ? 'ایڈمنسٹریٹو آڈٹ لاگز' : 'Administrative Audit Trail Logs'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isRTL ? 'ڈیٹا بیس میں محفوظ تمام کارروائیوں، منظوریوں اور تبدیلیوں کا ریکارڈ' : 'Immutable ledger of actions, approvals, inspections, and rule updates'}
                </p>
              </div>

              <div className="overflow-x-auto w-full min-w-0">
                <table className="w-full text-xs min-w-[650px]">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-slate-500 font-extrabold uppercase">
                      <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'صارف' : 'User'}</th>
                      <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'کارروائی' : 'Action'}</th>
                      <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ماڈیول' : 'Module'}</th>
                      <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'متعلقہ ریکارڈ' : 'Target ID'}</th>
                      <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'وقت' : 'Timestamp'}</th>
                      <th className={`py-3 px-4 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400 font-semibold">
                          {isRTL ? 'ابھی تک کوئی آڈٹ لاگ ریکارڈ نہیں ہے۔' : 'No audit logs recorded in database yet.'}
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4 font-black text-slate-900">{log.user}</td>
                          <td className="py-3 px-4 font-bold text-slate-800">{log.action}</td>
                          <td className="py-3 px-4 text-slate-600">{log.module}</td>
                          <td className="py-3 px-4 font-mono text-orange-700">{log.houseId}</td>
                          <td className="py-3 px-4 font-mono text-slate-400">{log.timestamp}</td>
                          <td className={`py-3 px-4 ${isRTL ? 'text-left' : 'text-right'}`}>
                            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {log.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
