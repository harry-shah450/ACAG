import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useDashboardData } from '../context/DashboardDataContext';
import { generateDprPdf } from '../utils/pdfGenerator';
import {
  Building2,
  Activity,
  HardHat,
  ShieldAlert,
  AlertTriangle,
  Plus,
  MapPin,
  Maximize2,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ThermometerSun,
  Droplets,
  Check,
  ClipboardCheck,
  Download,
  Home,
  BarChart3,
  PieChart,
  X
} from 'lucide-react';

const TAB_SECTIONS = [
  'kpis',
  'stages',
  'status',
  'gis',
  'alerts',
  'visits',
  'activity',
];

const DashboardDropdownTab = ({
  id,
  isOpen,
  onToggle,
  title,
  subtitle,
  badge,
  icon: Icon,
  tabBgClass,
  iconBgClass,
  badgeClass,
  isRTL,
  className = '',
  children,
}) => {
  return (
    <div
      className={`rounded-2xl overflow-hidden border transition-all duration-200 ${
        isOpen ? 'border-slate-200 bg-white shadow-sm' : 'border-slate-200/80 bg-white shadow-2xs'
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={isOpen}
        className={`w-full px-5 py-4 flex items-center justify-between gap-4 transition-colors duration-200 cursor-pointer ${tabBgClass} ${
          isRTL ? 'text-right' : 'text-left'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${iconBgClass}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-slate-600 font-medium mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {badge && (
            <span className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap ltr-isolate ${badgeClass}`}>
              {badge}
            </span>
          )}
          <span className="h-8 w-8 rounded-xl bg-white/80 border border-slate-200/80 flex items-center justify-center text-slate-600">
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="p-5 bg-white border-t border-slate-100">{children}</div>
      )}
    </div>
  );
};

export const Dashboard = () => {
  const { user } = useAuth();
  const { t, isRTL } = useLanguage();
  const navigate = useNavigate();

  const {
    houses,
    engineers,
    visits,
    workers,
    safetyIssues,
    loans,
    auditLogs,
  } = useDashboardData();

  const [selectedMapHouse, setSelectedMapHouse] = useState(null);
  const [openTabs, setOpenTabs] = useState({});

  const toggleTab = (id) => {
    setOpenTabs((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const anyTabOpen = TAB_SECTIONS.some((key) => openTabs[key]);

  const toggleAllTabs = () => {
    const nextState = !anyTabOpen;
    const updated = {};
    TAB_SECTIONS.forEach((key) => {
      updated[key] = nextState;
    });
    setOpenTabs(updated);
  };

  // Live statistics
  const totalHousesCount = houses.length;
  const pendingApplicationsCount = houses.filter((h) => h.status === 'Pending').length;
  const underConstructionCount = houses.filter((h) => h.status === 'Under Construction').length;
  const completedHousesCount = houses.filter((h) => h.status === 'Completed').length;
  const pendingInspectionsCount = visits.filter((v) => v.status === 'Scheduled').length;
  const totalEngineersCount = engineers.length;
  const openSafetyIssuesCount = safetyIssues.filter((s) => s.status === 'Open').length;

  // Construction Stage counts
  const stageStats = [
    { stage: 'Foundation', count: houses.filter((h) => h.stage === 'Foundation').length, color: 'bg-emerald-500' },
    { stage: 'Structure', count: houses.filter((h) => h.stage === 'Structure').length, color: 'bg-blue-500' },
    { stage: 'Roof', count: houses.filter((h) => h.stage === 'Roof').length, color: 'bg-amber-500' },
    { stage: 'Electrical', count: houses.filter((h) => h.stage === 'Electrical').length, color: 'bg-indigo-500' },
    { stage: 'Plumbing', count: houses.filter((h) => h.stage === 'Plumbing').length, color: 'bg-cyan-500' },
    { stage: 'Finishing', count: houses.filter((h) => h.stage === 'Finishing').length, color: 'bg-purple-500' },
    { stage: 'Completed', count: houses.filter((h) => h.stage === 'Completed').length, color: 'bg-emerald-700' },
  ];

  const avgProgramProgress = Math.round(
    houses.reduce((acc, h) => acc + (h.progressPct || 0), 0) / (houses.length || 1)
  );

  const statusCounts = {
    pending: houses.filter((h) => h.status === 'Pending').length,
    approved: houses.filter((h) => h.status === 'Approved').length,
    construction: houses.filter((h) => h.status === 'Under Construction').length,
    completed: houses.filter((h) => h.status === 'Completed').length,
    revisit: houses.filter((h) => h.status === 'Re-Visit' || h.reInspectionRequired).length,
    rejected: houses.filter((h) => h.status === 'Rejected' && !h.reInspectionRequired).length,
  };

  const getMarkerColor = (house) => {
    if (house.safetyIssuesCount > 0 || house.environmentalRisk === 'Critical') return 'bg-rose-600 ring-rose-300';
    if (house.status === 'Completed') return 'bg-emerald-600 ring-emerald-300';
    if (house.status === 'Under Construction') return 'bg-blue-600 ring-blue-300';
    return 'bg-amber-500 ring-amber-200';
  };

  return (
    <div className="space-y-4">
      {/* =========================================================================
          HEADER: Title + Clean Single-Row Action Bar
         ========================================================================= */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 uppercase tracking-wider">
              ACAG Government Administrative MIS
            </span>
            <span className="text-xs text-slate-400 font-medium">• Punjab Region</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-1.5">
            {t('dashboardOverview')}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('dashboardDesc')}
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAllTabs}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-600" />
            <span>
              {anyTabOpen
                ? isRTL
                  ? 'سب چھپائیں'
                  : 'Collapse All'
                : isRTL
                ? 'سب کھولیں'
                : 'Expand All'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              generateDprPdf({
                houses,
                engineers,
                visits,
                workers,
                safetyIssues,
                loans,
                date: new Date().toISOString().split('T')[0],
                scope: 'Punjab Province (All Divisions)',
                generatedBy: user?.username || 'Admin',
              });
            }}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-bold hover:bg-slate-50 transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Download Daily Progress Report (PDF)"
          >
            <Download className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span>Download DPR</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/engineer-visits')}
            className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span>{t('newProjectBtn')}</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          TAB 1: KEY PROGRAM STATISTICS (7 KPI Cards)
         ========================================================================= */}
      <DashboardDropdownTab
        id="kpis"
        isOpen={!!openTabs.kpis}
        onToggle={toggleTab}
        icon={Building2}
        tabBgClass="bg-emerald-50 hover:bg-emerald-100/70"
        iconBgClass="bg-emerald-100 text-emerald-700"
        badgeClass="bg-white text-emerald-800 border border-emerald-200"
        title={isRTL ? 'کلیدی اعداد و شمار' : 'Key Program Statistics'}
        subtitle={
          isRTL
            ? 'مکانات، درخواستیں، معائنے، انجینئرز اور سیفٹی خلاصہ'
            : 'Houses, Applications, Inspections, Engineers & Safety Summary'
        }
        badge={isRTL ? `${totalHousesCount} مکانات • ${totalEngineersCount} انجینئرز` : `${totalHousesCount} Houses • ${totalEngineersCount} Engineers`}
        isRTL={isRTL}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3 min-w-0">
          {/* 1. Total Houses */}
          <div
            onClick={() => navigate('/houses')}
            className="bg-slate-50/80 rounded-2xl p-3.5 border border-slate-200 flex flex-col justify-between hover:bg-white hover:shadow-md hover:border-blue-300 transition duration-200 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-blue-100 text-blue-700 group-hover:bg-blue-600 group-hover:text-white transition flex items-center justify-center shrink-0">
                <Building2 className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold text-emerald-600 flex items-center shrink-0 ltr-isolate">
                +14% <ArrowUpRight className="h-2.5 w-2.5" />
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block truncate">
                {t('totalHouses')}
              </span>
              <span className="text-xl font-black text-slate-900 mt-0.5 block group-hover:text-blue-600 transition ltr-isolate">
                {totalHousesCount}
              </span>
            </div>
          </div>

          {/* 2. Pending Applications */}
          <div
            onClick={() => navigate('/houses?tab=APPLICATIONS')}
            className="bg-slate-50/80 rounded-2xl p-3.5 border border-slate-200 flex flex-col justify-between hover:bg-white hover:shadow-md hover:border-amber-300 transition duration-200 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-amber-100 text-amber-700 group-hover:bg-amber-500 group-hover:text-white transition flex items-center justify-center shrink-0">
                <Clock className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded shrink-0">
                {isRTL ? 'جائزہ درکار' : 'Review'}
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block truncate">
                {t('pendingApplications')}
              </span>
              <span className="text-xl font-black text-amber-700 mt-0.5 block ltr-isolate">
                {pendingApplicationsCount}
              </span>
            </div>
          </div>

          {/* 3. Houses Under Construction */}
          <div
            onClick={() => navigate('/houses?tab=UNDER_CONSTRUCTION')}
            className="bg-slate-50/80 rounded-2xl p-3.5 border border-slate-200 flex flex-col justify-between hover:bg-white hover:shadow-md hover:border-indigo-300 transition duration-200 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-indigo-100 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white transition flex items-center justify-center shrink-0">
                <Activity className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold text-indigo-600 shrink-0">
                {isRTL ? 'فعال' : 'Active'}
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block truncate">
                {isRTL ? 'زیر تعمیر' : 'Under Const.'}
              </span>
              <span className="text-xl font-black text-indigo-900 mt-0.5 block ltr-isolate">
                {underConstructionCount}
              </span>
            </div>
          </div>

          {/* 4. Completed Houses */}
          <div
            onClick={() => navigate('/houses?tab=COMPLETED')}
            className="bg-slate-50/80 rounded-2xl p-3.5 border border-slate-200 flex flex-col justify-between hover:bg-white hover:shadow-md hover:border-emerald-300 transition duration-200 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-emerald-100 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white transition flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded shrink-0">
                {isRTL ? 'تیار' : 'Ready'}
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block truncate">
                {isRTL ? 'مکمل شدہ' : 'Completed'}
              </span>
              <span className="text-xl font-black text-emerald-700 mt-0.5 block ltr-isolate">
                {completedHousesCount}
              </span>
            </div>
          </div>

          {/* 5. Pending Inspections */}
          <div
            onClick={() => navigate('/engineer-visits?filter=SCHEDULED')}
            className="bg-slate-50/80 rounded-2xl p-3.5 border border-slate-200 flex flex-col justify-between hover:bg-white hover:shadow-md hover:border-orange-300 transition duration-200 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-orange-100 text-orange-700 group-hover:bg-orange-600 group-hover:text-white transition flex items-center justify-center shrink-0">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold text-orange-600 shrink-0">
                {isRTL ? 'قطار میں' : 'Queue'}
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block truncate">
                {isRTL ? 'زیر التواء معائنے' : 'Pending Insp.'}
              </span>
              <span className="text-xl font-black text-orange-700 mt-0.5 block ltr-isolate">
                {pendingInspectionsCount}
              </span>
            </div>
          </div>

          {/* 6. Total Engineers */}
          <div
            onClick={() => navigate('/engineers')}
            className="bg-slate-50/80 rounded-2xl p-3.5 border border-slate-200 flex flex-col justify-between hover:bg-white hover:shadow-md hover:border-purple-300 transition duration-200 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-purple-100 text-purple-700 group-hover:bg-purple-600 group-hover:text-white transition flex items-center justify-center shrink-0">
                <HardHat className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold text-slate-500 shrink-0">
                {isRTL ? 'پی ای سی رجسٹرڈ' : 'PEC Reg.'}
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block truncate">
                {t('totalEngineers')}
              </span>
              <span className="text-xl font-black text-slate-900 mt-0.5 block ltr-isolate">
                {totalEngineersCount}
              </span>
            </div>
          </div>

          {/* 7. Open Safety Issues */}
          <div
            onClick={() => navigate('/safety')}
            className="bg-slate-50/80 rounded-2xl p-3.5 border border-slate-200 flex flex-col justify-between hover:bg-white hover:shadow-md hover:border-rose-300 transition duration-200 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-rose-100 text-rose-700 group-hover:bg-rose-600 group-hover:text-white transition flex items-center justify-center shrink-0">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded shrink-0">
                {isRTL ? 'زیادہ خطرہ' : 'High Risk'}
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block truncate">
                {isRTL ? 'سیفٹی مسائل' : 'Safety Issues'}
              </span>
              <span className="text-xl font-black text-rose-700 mt-0.5 block ltr-isolate">
                {openSafetyIssuesCount}
              </span>
            </div>
          </div>
        </div>
      </DashboardDropdownTab>

      {/* =========================================================================
          TAB 2: CONSTRUCTION STAGE OVERVIEW
         ========================================================================= */}
      <DashboardDropdownTab
        id="stages"
        isOpen={!!openTabs.stages}
        onToggle={toggleTab}
        icon={BarChart3}
        tabBgClass="bg-sky-50 hover:bg-sky-100/70"
        iconBgClass="bg-sky-100 text-sky-700"
        badgeClass="bg-white text-sky-800 border border-sky-200"
        title={isRTL ? 'تعمیراتی مراحل کا جائزہ' : 'Construction Stage Overview'}
        subtitle={
          isRTL
            ? `پروگرام کی مجموعی تکمیل: ${avgProgramProgress}%`
            : `Program Completion Index: ${avgProgramProgress}%`
        }
        badge={`${avgProgramProgress}% ${isRTL ? 'اوسط پیش رفت' : 'Avg Progress'}`}
        isRTL={isRTL}
      >
        <div className="space-y-2.5 py-1">
          {stageStats.map((item, idx) => {
            const stageLabelUrdu =
              {
                Foundation: 'بنیاد',
                Structure: 'ڈھانچہ و چنائی',
                Roof: 'چھت و سلیب',
                Electrical: 'برقی وائرنگ',
                Plumbing: 'پلمبنگ و سینیٹری',
                Finishing: 'فنشنگ و روغن',
                Completed: 'مکمل شدہ',
              }[item.stage] || item.stage;

            return (
              <div key={idx} className="space-y-1">
                <div className="flex justify-between text-xs font-bold text-slate-800">
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${item.color} shrink-0`} />
                    <span>{isRTL ? stageLabelUrdu : item.stage}</span>
                  </div>
                  <span className="text-slate-900 font-extrabold flex items-center gap-1">
                    <span className="ltr-isolate">{item.count}</span>
                    <span className="text-[11px] text-slate-500 font-normal">
                      {isRTL ? 'مکانات' : 'Houses'}
                    </span>
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${(item.count / (houses.length || 1)) * 100}%` }}
                    className={`h-full rounded-full ${item.color} transition-all duration-500 min-w-[6px]`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-3 mt-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-500">
          <span>
            {isRTL
              ? 'معیاری اے سی اے جی 7 مراحل کی پیش رفت'
              : 'Standard ACAG 7-Stage Milestone Progression'}
          </span>
          <button
            type="button"
            onClick={() => navigate('/houses')}
            className="text-sky-700 hover:text-sky-900 font-bold flex items-center gap-0.5 cursor-pointer"
          >
            <span>{isRTL ? 'تمام مکانات دیکھیں' : 'View Houses'}</span>
            <ChevronRight className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </DashboardDropdownTab>

      {/* =========================================================================
          TAB 3: HOUSE STATUS
         ========================================================================= */}
      <DashboardDropdownTab
        id="status"
        isOpen={!!openTabs.status}
        onToggle={toggleTab}
        icon={PieChart}
        tabBgClass="bg-indigo-50 hover:bg-indigo-100/70"
        iconBgClass="bg-indigo-100 text-indigo-700"
        badgeClass="bg-white text-indigo-800 border border-indigo-200"
        title={isRTL ? 'مکانات کی صورتحال' : 'House Status'}
        subtitle={isRTL ? 'مراحل کی مجموعی تقسیم' : 'Lifecycle Distribution'}
        badge={`${totalHousesCount} ${isRTL ? 'کل' : 'Total'}`}
        isRTL={isRTL}
      >
        <div className="py-1 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-4 flex justify-center">
            <div className="relative h-36 w-36 flex items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="14" fill="none" stroke="#f1f5f9" strokeWidth="4.2" />
                {statusCounts.completed > 0 && (
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="4.2"
                    strokeDasharray={`${(statusCounts.completed / (totalHousesCount || 1)) * 100} 100`}
                    strokeDashoffset="0"
                  />
                )}
                {statusCounts.construction > 0 && (
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="4.2"
                    strokeDasharray={`${(statusCounts.construction / (totalHousesCount || 1)) * 100} 100`}
                    strokeDashoffset={`-${(statusCounts.completed / (totalHousesCount || 1)) * 100}`}
                  />
                )}
                {statusCounts.revisit > 0 && (
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="#8b5cf6"
                    strokeWidth="4.2"
                    strokeDasharray={`${(statusCounts.revisit / (totalHousesCount || 1)) * 100} 100`}
                    strokeDashoffset={`-${((statusCounts.completed + statusCounts.construction) / (totalHousesCount || 1)) * 100}`}
                  />
                )}
                {statusCounts.approved > 0 && (
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="4.2"
                    strokeDasharray={`${(statusCounts.approved / (totalHousesCount || 1)) * 100} 100`}
                    strokeDashoffset={`-${((statusCounts.completed + statusCounts.construction + statusCounts.revisit) / (totalHousesCount || 1)) * 100}`}
                  />
                )}
                {statusCounts.rejected > 0 && (
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="4.2"
                    strokeDasharray={`${(statusCounts.rejected / (totalHousesCount || 1)) * 100} 100`}
                    strokeDashoffset={`-${((statusCounts.completed + statusCounts.construction + statusCounts.revisit + statusCounts.approved) / (totalHousesCount || 1)) * 100}`}
                  />
                )}
              </svg>
              <div className="absolute text-center flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xl font-black text-slate-900 leading-none ltr-isolate">
                  {totalHousesCount}
                </span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
                  {isRTL ? 'کل' : 'Total'}
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-8 space-y-1.5 text-xs">
            {[
              { key: 'completed', label: isRTL ? 'مکمل شدہ' : 'Completed', count: statusCounts.completed, color: 'bg-emerald-500', tab: 'COMPLETED' },
              { key: 'construction', label: isRTL ? 'زیر تعمیر' : 'Under Construction', count: statusCounts.construction, color: 'bg-blue-500', tab: 'UNDER_CONSTRUCTION' },
              { key: 'revisit', label: isRTL ? 'دوبارہ معائنہ مطلوب' : 'Re-Visit Required', count: statusCounts.revisit, color: 'bg-purple-500', tab: 'REVISIT' },
              { key: 'approved', label: isRTL ? 'منظور شدہ' : 'Approved', count: statusCounts.approved, color: 'bg-amber-500', tab: 'APPROVED' },
              { key: 'rejected', label: isRTL ? 'مسترد شدہ' : 'Rejected', count: statusCounts.rejected, color: 'bg-rose-500', tab: 'REJECTED' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(`/houses?tab=${item.tab}`)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-100 transition duration-150 cursor-pointer group"
              >
                <span className="flex items-center gap-2.5 text-xs font-bold text-slate-700 group-hover:text-slate-900">
                  <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                  <span>{item.label}</span>
                </span>
                <span className="font-bold text-xs text-slate-900 group-hover:text-indigo-700 transition ltr-isolate">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </DashboardDropdownTab>

      {/* =========================================================================
          TAB 4: PUNJAB GIS GEOSPATIAL GRID
         ========================================================================= */}
      <DashboardDropdownTab
        id="gis"
        isOpen={!!openTabs.gis}
        onToggle={toggleTab}
        icon={MapPin}
        tabBgClass="bg-slate-100 hover:bg-slate-200/70"
        iconBgClass="bg-white text-slate-700 border border-slate-200"
        badgeClass="bg-white text-slate-800 border border-slate-200"
        title={isRTL ? 'پنجاب جی آئی ایس جیو اسپیتیل گرڈ' : 'Punjab GIS Geospatial Grid'}
        subtitle={
          isRTL
            ? 'پنجاب بھر کے پراجیکٹس کی لائیو لوکیشن اور صورتحال'
            : 'Live Punjab Project Geo-pins with real-time status'
        }
        badge={`${houses.length} ${isRTL ? 'سائٹس' : 'Sites'}`}
        isRTL={isRTL}
      >
        <div className="flex justify-end mb-3">
          <button
            type="button"
            onClick={() => navigate('/gis-map')}
            className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>{isRTL ? 'مکمل نقشہ' : 'Full GIS Map'}</span>
          </button>
        </div>

        <div className="relative bg-slate-900 rounded-2xl p-4 min-h-[280px] border border-slate-800 overflow-hidden flex items-center justify-center">
          <div className="absolute inset-0 opacity-25 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:20px_20px]" />

          <div className="relative w-full max-w-lg h-60">
            {houses.slice(0, 7).map((h, i) => {
              const posStyles = [
                { top: '16%', left: '42%' },
                { top: '34%', left: '65%' },
                { top: '46%', left: '76%' },
                { top: '48%', left: '46%' },
                { top: '72%', left: '32%' },
                { top: '82%', left: '44%' },
                { top: '26%', left: '26%' },
              ][i] || { top: '50%', left: '50%' };

              const isSelected = selectedMapHouse?.id === h.id;

              return (
                <div
                  key={h.id}
                  style={posStyles}
                  onClick={() => setSelectedMapHouse(isSelected ? null : h)}
                  className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer group z-20"
                  title={`${h.district} (${h.id})`}
                >
                  <span className="absolute -inset-1 rounded-full bg-emerald-500/30 animate-ping opacity-75" />
                  <div
                    className={`relative h-7 w-7 rounded-full text-white text-[10px] font-black flex items-center justify-center shadow-lg border-2 border-white transition-all duration-200 group-hover:scale-125 ${getMarkerColor(
                      h
                    )} ${isSelected ? 'scale-125 ring-4 ring-emerald-400' : ''}`}
                  >
                    <span className="ltr-isolate">{h.progressPct}%</span>
                  </div>
                  <span className="text-[10px] font-bold bg-slate-900/90 text-white px-2 py-0.5 rounded-md border border-slate-700 mt-1 block whitespace-nowrap text-center shadow-md">
                    {h.district}
                  </span>
                </div>
              );
            })}
          </div>

          {selectedMapHouse && (
            <div className="absolute bottom-3 left-3 right-3 bg-slate-900/95 backdrop-blur-md p-3 rounded-2xl border border-slate-700/80 shadow-2xl z-30 flex items-center justify-between gap-3 text-white">
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center justify-center font-black shrink-0">
                  <Home className="h-5 w-5" />
                </div>
                <div className="truncate">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-300 ltr-isolate">
                      {selectedMapHouse.id}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-white/10 text-slate-200">
                      {selectedMapHouse.stage}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-white truncate">
                    {selectedMapHouse.ownerName} • {selectedMapHouse.district}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate(`/houses?highlight=${selectedMapHouse.id}`)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  {isRTL ? 'تفصیلات دیکھیں ←' : 'View Details →'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMapHouse(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
                  title={isRTL ? 'بند کریں' : 'Close'}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100 text-xs font-bold text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> {isRTL ? 'مکمل شدہ' : 'Completed'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> {isRTL ? 'زیر تعمیر' : 'Under Construction'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> {isRTL ? 'زیر التواء منظوری' : 'Pending Approval'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> {isRTL ? 'زیادہ سیفٹی خطرہ' : 'High Safety Risk'}
          </span>
        </div>
      </DashboardDropdownTab>

      {/* =========================================================================
          TAB 5: LIVE ALERTS & HAZARDS HUB
         ========================================================================= */}
      <DashboardDropdownTab
        id="alerts"
        isOpen={!!openTabs.alerts}
        onToggle={toggleTab}
        icon={ShieldAlert}
        tabBgClass="bg-rose-50 hover:bg-rose-100/70"
        iconBgClass="bg-rose-100 text-rose-700"
        badgeClass="bg-white text-rose-800 border border-rose-200"
        title={isRTL ? 'لائیو الرٹس و خطرات کا مرکز' : 'Live Alerts & Hazards Hub'}
        subtitle={
          isRTL
            ? 'ریئل ٹائم سیفٹی خلاف ورزیاں اور ماحولیاتی انتباہات'
            : 'Real-time safety violations & climate alerts'
        }
        badge={`${openSafetyIssuesCount} ${isRTL ? 'فعال' : 'Active'}`}
        isRTL={isRTL}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 uppercase tracking-wider">
                {isRTL ? 'سیفٹی واقعات و مسائل' : 'Safety Incidents'}
              </span>
              <button
                type="button"
                onClick={() => navigate('/safety')}
                className="font-bold text-rose-700 hover:text-rose-900 transition flex items-center gap-0.5 cursor-pointer"
              >
                <span>{isRTL ? 'تمام دیکھیں' : 'Manage'}</span>
                <ChevronRight className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <div className="space-y-2">
              {safetyIssues.slice(0, 2).map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate('/safety')}
                  className="p-3 rounded-2xl bg-rose-50/50 hover:bg-rose-50 border border-rose-200/70 transition cursor-pointer flex items-start gap-2.5"
                >
                  <div className="h-7 w-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900 truncate">{item.issueType}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-900 shrink-0">
                        {item.severity}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">{item.description}</p>
                    <div className="text-[11px] text-slate-400 mt-1 ltr-isolate">
                      {item.houseId} • {item.assignedEngineer}
                    </div>
                  </div>
                </div>
              ))}
              {safetyIssues.length === 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-500">
                  {isRTL ? 'کوئی فعال سیفٹی مسئلہ نہیں ہے۔' : 'No active safety incidents reported.'}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 uppercase tracking-wider">
                {isRTL ? 'ماحولیاتی و موسمی انتباہات' : 'Environmental Advisories'}
              </span>
              <button
                type="button"
                onClick={() => navigate('/environmental')}
                className="font-bold text-amber-700 hover:text-amber-900 transition flex items-center gap-0.5 cursor-pointer"
              >
                <span>{isRTL ? 'مانیٹر کریں' : 'Monitor'}</span>
                <ChevronRight className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <div
                onClick={() => navigate('/environmental')}
                className="p-3 rounded-2xl bg-amber-50/60 hover:bg-amber-50 border border-amber-200/70 transition cursor-pointer flex items-start gap-2.5"
              >
                <div className="h-7 w-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                  <ThermometerSun className="h-3.5 w-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {isRTL ? 'شدید گرمی اور ہیٹ ویو الرٹ' : 'High Temperature & Heatwave'}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 ltr-isolate">
                      42°C
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">
                    {isRTL
                      ? 'بہاولپور اور رحیم یار خان: ہر 45 منٹ بعد پانی پینے کا وقفہ لازمی۔'
                      : 'Bahawalpur & RYK: Mandatory hydration breaks every 45 mins.'}
                  </p>
                </div>
              </div>

              <div
                onClick={() => navigate('/environmental')}
                className="p-3 rounded-2xl bg-sky-50/60 hover:bg-sky-50 border border-sky-200/70 transition cursor-pointer flex items-start gap-2.5"
              >
                <div className="h-7 w-7 rounded-lg bg-sky-100 text-sky-800 flex items-center justify-center shrink-0 mt-0.5">
                  <Droplets className="h-3.5 w-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {isRTL ? 'مون سون بارشوں کی پیشگوئی' : 'Monsoon Rain Forecast'}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-100 text-sky-900">
                      {isRTL ? 'سیالکوٹ' : 'Sialkot'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">
                    {isRTL
                      ? 'سیالکوٹ: کنکریٹ سلیب کا کام 24 گھنٹے کے لیے موخر۔'
                      : 'ACAG-S-9911: Concrete slab pouring paused for 24 hours.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DashboardDropdownTab>

      {/* =========================================================================
          TAB 6: RECENT FIELD ENGINEER VISITS & INSPECTIONS
         ========================================================================= */}
      <DashboardDropdownTab
        id="visits"
        isOpen={!!openTabs.visits}
        onToggle={toggleTab}
        icon={ClipboardCheck}
        tabBgClass="bg-teal-50 hover:bg-teal-100/70"
        iconBgClass="bg-teal-100 text-teal-700"
        badgeClass="bg-white text-teal-800 border border-teal-200"
        title={isRTL ? 'فیلڈ انجینئرز کے حالیہ معائناتی دورے' : 'Recent Field Engineer Visits & Inspections'}
        subtitle={
          isRTL
            ? 'کوالٹی چیک پوائنٹس اور سیفٹی آڈٹس'
            : 'Quality checkpoints and safety audits'
        }
        badge={`${visits.length} ${isRTL ? 'دورے' : 'Visits'}`}
        isRTL={isRTL}
      >
        <div className="flex justify-end mb-3">
          <button
            type="button"
            onClick={() => navigate('/engineer-visits')}
            className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
          >
            {isRTL ? 'تمام دورے دیکھیں' : 'Manage All Visits'}
          </button>
        </div>

        <div className="overflow-x-auto w-full min-w-0">
          <table className="w-full text-xs min-w-[620px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-bold uppercase tracking-wider">
                <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان' : 'House'}</th>
                <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر' : 'Engineer'}</th>
                <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'دورے کی نوعیت' : 'Visit Type'}</th>
                <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تاریخ و وقت' : 'Date & Time'}</th>
                <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                <th className={`py-3 px-4 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائی' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visits.slice(0, 5).map((v) => {
                const visitTypeUrdu =
                  {
                    'Safety Inspection': 'سیفٹی معائنہ',
                    'Final Inspection': 'حتمی معائنہ',
                    'Construction Inspection': 'تعمیراتی معائنہ',
                    'Progress Verification': 'پیش رفت کی تصدیق',
                  }[v.visitType] || v.visitType;

                return (
                  <tr key={v.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4">
                      <div className="font-bold text-emerald-700 ltr-isolate">{v.houseId}</div>
                      <div className="text-[11px] text-slate-500">{v.houseAddress}</div>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">{v.engineerName}</td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {isRTL ? visitTypeUrdu : v.visitType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">
                      <div className="ltr-isolate">{v.visitDate}</div>
                      <div className="text-[11px] text-slate-400 ltr-isolate">{v.visitTime}</div>
                    </td>
                    <td className="py-3 px-4">
                      {v.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <Check className="h-3 w-3" /> {isRTL ? 'مکمل' : 'Completed'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <Clock className="h-3 w-3" /> {isRTL ? 'شیڈول شدہ' : 'Scheduled'}
                        </span>
                      )}
                    </td>
                    <td className={`py-3 px-4 ${isRTL ? 'text-left' : 'text-right'}`}>
                      <button
                        type="button"
                        onClick={() => navigate(`/engineer-visits?visitId=${v.id}`)}
                        className="px-2.5 py-1 bg-white border border-slate-200 hover:border-teal-300 text-slate-700 text-xs font-bold rounded-lg transition cursor-pointer"
                      >
                        {isRTL ? 'رپورٹ دیکھیں' : 'Inspect Report'}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {visits.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-slate-400">
                    {isRTL ? 'کوئی معائنہ ریکارڈ موجود نہیں ہے۔' : 'No field engineer visits recorded yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </DashboardDropdownTab>

      {/* =========================================================================
          TAB 7: RECENT ADMIN & SYSTEM ACTIVITY
         ========================================================================= */}
      <DashboardDropdownTab
        id="activity"
        isOpen={!!openTabs.activity}
        onToggle={toggleTab}
        icon={Activity}
        tabBgClass="bg-amber-50 hover:bg-amber-100/70"
        iconBgClass="bg-amber-100 text-amber-800"
        badgeClass="bg-white text-amber-900 border border-amber-200"
        title={isRTL ? 'حالیہ انتظامی و سسٹم سرگرمیاں' : 'Recent Admin & System Activity'}
        subtitle={
          isRTL
            ? 'تمام انتظامی اور فیلڈ کارروائیوں کا تاریخی ریکارڈ'
            : 'Chronological administrative and field audit trail'
        }
        badge={`${auditLogs.length} ${isRTL ? 'لاگز' : 'Logs'}`}
        isRTL={isRTL}
      >
        <div className="flex justify-end mb-3">
          <button
            type="button"
            onClick={() => navigate('/settings?tab=audit')}
            className="text-xs font-bold text-amber-800 hover:text-amber-950 cursor-pointer"
          >
            {isRTL ? 'مکمل آڈٹ لاگز دیکھیں ←' : 'Full Audit Logs →'}
          </button>
        </div>

        {auditLogs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {auditLogs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2.5"
              >
                <div className="h-2 w-2 rounded-full bg-amber-600 mt-1.5 shrink-0" />
                <div className="flex-1 overflow-hidden">
                  <div className="text-xs font-bold text-slate-900 truncate">{log.action}</div>
                  <div className="text-xs text-slate-600 truncate">
                    {log.module} • {log.houseId}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 ltr-isolate">
                    {log.timestamp} • by {log.user}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 text-center py-4">
            {isRTL ? 'کوئی حالیہ سرگرمی ریکارڈ نہیں ہے۔' : 'No recent system activity recorded yet.'}
          </p>
        )}
      </DashboardDropdownTab>
    </div>
  );
};

export default Dashboard;
