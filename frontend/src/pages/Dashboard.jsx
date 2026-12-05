import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useDashboardData } from '../context/DashboardDataContext';
import { ACAG_PHASES, getHousePhase } from '../constants/acag';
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

const CompactDropdownPanel = ({
  config,
  isOpen,
  onToggle,
  isRTL,
  fullWidth = false,
  children,
}) => {
  if (!config) return null;
  const Icon = config.icon;
  return (
    <div
      className={`rounded-[8px] overflow-hidden border bg-white shadow-[0_4px_12px_rgba(0,0,0,0.05)] transition-all duration-150 ${
        isOpen || fullWidth ? 'md:col-span-2' : ''
      } ${
        isOpen
          ? 'border-[#00512C] shadow-sm'
          : 'border-[#BFC9BE] hover:border-[#00512C] hover:shadow-sm'
      }`}
    >
      <button
        type="button"
        onClick={() => onToggle(config.id)}
        aria-expanded={isOpen}
        title={config.title}
        className={`w-full px-3.5 py-2 min-h-[48px] flex items-center justify-between gap-2.5 bg-white hover:bg-[#F0F3FF]/40 transition-colors duration-150 cursor-pointer ${
          isRTL ? 'text-right' : 'text-left'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 text-white ${config.iconBoxClass}`}>
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold tracking-tight text-[#111C2D] leading-snug">
              {config.title}
            </div>
            {config.subtitle && (
              <p className="text-[11.5px] text-[#6F7A70] font-normal leading-snug">
                {config.subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {config.badge && (
            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ltr-isolate ${config.badgeClass}`}>
              {config.badge}
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[#6F7A70] transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[#00512C]' : ''
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div className="p-4 bg-[#F0F3FF] border-t border-[#E8EEFF]">{children}</div>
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
    safetyIssues,
    essInspections,
    auditLogs,
    showToast,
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

  // Construction Phase counts (4 official ACAG Phases matching the 15 Milestones)
  const phaseColors = {
    Foundation: 'bg-[#0F6B3E]',
    Plinth: 'bg-[#2563EB]',
    Roof: 'bg-[#895000]',
    Finishing: 'bg-[#00512C]',
  };
  const stageStats = ACAG_PHASES.map((phase) => ({
    stage: phase,
    count: houses.filter((h) => getHousePhase(h) === phase).length,
    color: phaseColors[phase] || 'bg-slate-500',
  }));

  const avgProgramProgress = houses.length > 0
    ? Math.round(houses.reduce((acc, h) => acc + (h.progressPct || 0), 0) / houses.length)
    : 0;

  const statusCounts = {
    pending: houses.filter((h) => h.status === 'Pending').length,
    approved: houses.filter((h) => h.status === 'Approved').length,
    construction: houses.filter((h) => h.status === 'Under Construction').length,
    completed: houses.filter((h) => h.status === 'Completed').length,
    revisit: houses.filter((h) => h.status === 'Re-Visit' || h.reInspectionRequired).length,
    rejected: houses.filter((h) => h.status === 'Rejected' && !h.reInspectionRequired).length,
  };

  const getMarkerColor = (house) => {
    if (house.safetyIssuesCount > 0 || house.environmentalRisk === 'Critical') return 'bg-[#BA1A1A] ring-red-300';
    if (house.status === 'Completed') return 'bg-[#0F6B3E] ring-emerald-300';
    if (house.status === 'Under Construction') return 'bg-[#2563EB] ring-blue-300';
    return 'bg-[#895000] ring-amber-200';
  };

  const tabConfigs = [
    {
      id: 'kpis',
      icon: Building2,
      iconBoxClass: 'bg-[#00512C]',
      badgeClass: 'bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]',
      shortTitle: isRTL ? 'کلیدی اعداد' : 'Program Stats',
      title: isRTL ? 'کلیدی اعداد و شمار' : 'Key Program Statistics',
      subtitle: isRTL ? 'مکانات، درخواستیں، معائنے، انجینئرز' : 'Houses, applications, inspections & engineers',
      badge: isRTL ? `${totalHousesCount} مکانات • ${totalEngineersCount} انجینئرز` : `${totalHousesCount} Houses • ${totalEngineersCount} Eng`,
    },
    {
      id: 'stages',
      icon: BarChart3,
      iconBoxClass: 'bg-[#2563EB]',
      badgeClass: 'bg-[#D7E3F9] text-[#535F71] border border-[#D7E3F9]',
      shortTitle: isRTL ? 'تعمیراتی مراحل' : 'Stage Overview',
      title: isRTL ? 'تعمیراتی مراحل کا جائزہ' : 'Construction Stage Overview',
      subtitle: isRTL ? `تکمیل انڈیکس: ${avgProgramProgress}%` : `Program completion index: ${avgProgramProgress}%`,
      badge: `${avgProgramProgress}% ${isRTL ? 'اوسط' : 'Avg'}`,
    },
    {
      id: 'status',
      icon: PieChart,
      iconBoxClass: 'bg-[#0F6B3E]',
      badgeClass: 'bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]',
      shortTitle: isRTL ? 'مکانات کی صورتحال' : 'House Status',
      title: isRTL ? 'مکانات کی صورتحال' : 'House Status',
      subtitle: isRTL ? 'مراحل کی مجموعی تقسیم' : 'Lifecycle distribution',
      badge: `${totalHousesCount} ${isRTL ? 'کل' : 'Total'}`,
    },
    {
      id: 'gis',
      icon: MapPin,
      iconBoxClass: 'bg-[#111C2D]',
      badgeClass: 'bg-[#F0F3FF] text-[#3F4941] border border-[#BFC9BE]',
      shortTitle: isRTL ? 'پنجاب جی آئی ایس' : 'Punjab GIS Grid',
      title: isRTL ? 'پنجاب جی آئی ایس جیو اسپیتیل گرڈ' : 'Punjab GIS Geospatial Grid',
      subtitle: isRTL ? 'لائیو لوکیشن اور صورتحال' : 'Live Punjab project geo-pins & status',
      badge: `${houses.length} ${isRTL ? 'سائٹس' : 'Sites'}`,
    },
    {
      id: 'alerts',
      icon: ShieldAlert,
      iconBoxClass: 'bg-[#BA1A1A]',
      badgeClass: 'bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/35',
      shortTitle: isRTL ? 'الرٹس و خطرات' : 'Alerts & Hazards',
      title: isRTL ? 'لائیو الرٹس و خطرات کا مرکز' : 'Live Alerts & Hazards Hub',
      subtitle: isRTL ? 'سیفٹی خلاف ورزیاں اور موسمی انتباہات' : 'Safety violations & climate advisories',
      badge: `${openSafetyIssuesCount} ${isRTL ? 'فعال' : 'Active'}`,
    },
    {
      id: 'visits',
      icon: ClipboardCheck,
      iconBoxClass: 'bg-[#0F6B3E]',
      badgeClass: 'bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]',
      shortTitle: isRTL ? 'انجینئر دورے' : 'Engineer Visits',
      title: isRTL ? 'فیلڈ انجینئرز کے حالیہ معائناتی دورے' : 'Recent Field Engineer Visits & Inspections',
      subtitle: isRTL ? 'کوالٹی چیک پوائنٹس اور سیفٹی آڈٹس' : 'Quality checkpoints & safety audits',
      badge: `${visits.length} ${isRTL ? 'دورے' : 'Visits'}`,
    },
    {
      id: 'activity',
      icon: Activity,
      iconBoxClass: 'bg-[#895000]',
      badgeClass: 'bg-[#FFDCBD] text-[#895000] border border-[#FCD34D]',
      shortTitle: isRTL ? 'سسٹم سرگرمیاں' : 'System Activity',
      title: isRTL ? 'حالیہ انتظامی و سسٹم سرگرمیاں' : 'Recent Admin & System Activity',
      subtitle: isRTL ? 'انتظامی اور فیلڈ کارروائیوں کا ریکارڈ' : 'Administrative & field audit trail',
      badge: `${auditLogs.length} ${isRTL ? 'لاگز' : 'Logs'}`,
    },
  ];
  const tabMap = Object.fromEntries(tabConfigs.map((cfg) => [cfg.id, cfg]));

  return (
    <div className="space-y-3">
      {/* =========================================================================
          EXECUTIVE HEADER STRIP: Solid Forest Emerald (#00512C) + White Typography
         ========================================================================= */}
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0F6B3E] text-[#F0F3FF] border border-[#95E9B0]/30 uppercase tracking-wider">
              ACAG Government Administrative MIS
            </span>
            <span className="text-[11px] text-[#95E9B0]/85 font-medium">• Punjab Region</span>
          </div>
          <h1 className="text-lg font-bold text-white tracking-tight mt-1">
            {t('dashboardOverview')}
          </h1>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {t('dashboardDesc')}
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAllTabs}
            className="px-3 py-1.5 rounded-md bg-[#0F6B3E] hover:bg-[#0F6B3E]/80 text-white border border-white/20 text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#95E9B0]" />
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
                safetyIssues,
                date: new Date().toISOString().split('T')[0],
                scope: 'Punjab Province (All Divisions)',
                generatedBy: user?.username || 'Admin',
              });
              showToast('Daily Progress Report (PDF) downloaded.');
            }}
            className="px-3 py-1.5 rounded-md bg-white hover:bg-[#F0F3FF] text-[#00512C] border border-white text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Download Daily Progress Report (PDF)"
          >
            <Download className="h-3.5 w-3.5 text-[#00512C] shrink-0" />
            <span>Download DPR</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/engineer-visits')}
            className="px-3.5 py-1.5 rounded-md bg-[#0F6B3E] hover:bg-[#00512C] text-white border border-[#95E9B0]/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>{t('newProjectBtn')}</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          2-COLUMN SIDE-BY-SIDE DROPDOWN TABS GRID
         ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
      {/* =========================================================================
          SLIM DROPDOWN 1: KEY PROGRAM STATISTICS
         ========================================================================= */}
      <CompactDropdownPanel
        config={tabMap.kpis}
        isOpen={!!openTabs.kpis}
        onToggle={toggleTab}
        isRTL={isRTL}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 min-w-0">
          {/* 1. Total Houses (Filled Punjab Green Primary KPI) */}
          <div
            onClick={() => navigate('/houses')}
            className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] text-white rounded-[12px] p-3 shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col justify-between hover:shadow-[0_4px_8px_rgba(0,81,44,0.25)] transition duration-150 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-white/15 text-white flex items-center justify-center shrink-0">
                <Building2 className="h-3.5 w-3.5" />
              </div>
              <span className="text-[10px] font-bold text-[#95E9B0] shrink-0 ltr-isolate">
                ACAG
              </span>
            </div>
            <div className="mt-2.5 min-w-0">
              <span className="text-[10px] font-bold text-[#95E9B0] uppercase tracking-wider block truncate">
                {t('totalHouses')}
              </span>
              <span className="text-lg font-bold text-white mt-0.5 block ltr-isolate">
                {totalHousesCount}
              </span>
            </div>
          </div>

          {/* 2. Pending Applications */}
          <div
            onClick={() => navigate('/houses?tab=APPLICATIONS')}
            className="bg-white rounded-[12px] p-3 border border-[#BFC9BE]/50 shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col justify-between hover:border-[#F59E0B] transition duration-150 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-[#FFDCBD] text-[#895000] group-hover:bg-[#F59E0B] group-hover:text-white transition flex items-center justify-center shrink-0">
                <Clock className="h-3.5 w-3.5" />
              </div>
              <span className="text-[10px] font-semibold text-[#895000] bg-[#FFDCBD] px-1.5 py-0.5 rounded shrink-0">
                {isRTL ? 'جائزہ' : 'Review'}
              </span>
            </div>
            <div className="mt-2.5 min-w-0">
              <span className="text-[10px] font-bold text-[#6F7A70] uppercase tracking-wider block truncate">
                {t('pendingApplications')}
              </span>
              <span className="text-lg font-bold text-[#895000] mt-0.5 block ltr-isolate">
                {pendingApplicationsCount}
              </span>
            </div>
          </div>

          {/* 3. Houses Under Construction */}
          <div
            onClick={() => navigate('/houses?tab=UNDER_CONSTRUCTION')}
            className="bg-white rounded-[12px] p-3 border border-[#BFC9BE]/50 shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col justify-between hover:border-[#2563EB] transition duration-150 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-[#D7E3F9] text-[#2563EB] group-hover:bg-[#2563EB] group-hover:text-white transition flex items-center justify-center shrink-0">
                <Activity className="h-3.5 w-3.5" />
              </div>
              <span className="text-[10px] font-semibold text-[#535F71] bg-[#D7E3F9] px-1.5 py-0.5 rounded shrink-0">
                {isRTL ? 'فعال' : 'Active'}
              </span>
            </div>
            <div className="mt-2.5 min-w-0">
              <span className="text-[10px] font-bold text-[#6F7A70] uppercase tracking-wider block truncate">
                {isRTL ? 'زیر تعمیر' : 'Under Const.'}
              </span>
              <span className="text-lg font-bold text-[#111C2D] mt-0.5 block ltr-isolate">
                {underConstructionCount}
              </span>
            </div>
          </div>

          {/* 4. Completed Houses */}
          <div
            onClick={() => navigate('/houses?tab=COMPLETED')}
            className="bg-white rounded-[12px] p-3 border border-[#BFC9BE]/50 shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col justify-between hover:border-[#0F6B3E] transition duration-150 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-[#A1F5BB]/45 text-[#00512C] group-hover:bg-[#0F6B3E] group-hover:text-white transition flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </div>
              <span className="text-[10px] font-semibold text-[#00512C] bg-[#A1F5BB]/45 px-1.5 py-0.5 rounded shrink-0">
                {isRTL ? 'تیار' : 'Ready'}
              </span>
            </div>
            <div className="mt-2.5 min-w-0">
              <span className="text-[10px] font-bold text-[#6F7A70] uppercase tracking-wider block truncate">
                {isRTL ? 'مکمل شدہ' : 'Completed'}
              </span>
              <span className="text-lg font-bold text-[#0F6B3E] mt-0.5 block ltr-isolate">
                {completedHousesCount}
              </span>
            </div>
          </div>

          {/* 5. Pending Inspections */}
          <div
            onClick={() => navigate('/engineer-visits?filter=SCHEDULED')}
            className="bg-white rounded-lg p-3 border border-[#BFC9BE] flex flex-col justify-between hover:border-[#895000] transition duration-150 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-md bg-[#FFDCBD] text-[#895000] group-hover:bg-[#895000] group-hover:text-white transition flex items-center justify-center shrink-0">
                <ClipboardCheck className="h-3.5 w-3.5" />
              </div>
              <span className="text-[10px] font-semibold text-[#895000] bg-[#FFDCBD] px-1.5 py-0.5 rounded shrink-0">
                {isRTL ? 'قطار میں' : 'Queue'}
              </span>
            </div>
            <div className="mt-2.5 min-w-0">
              <span className="text-[10px] font-bold text-[#6F7A70] uppercase tracking-wider block truncate">
                {isRTL ? 'زیر التواء معائنے' : 'Pending Insp.'}
              </span>
              <span className="text-lg font-bold text-[#895000] mt-0.5 block ltr-isolate">
                {pendingInspectionsCount}
              </span>
            </div>
          </div>

          {/* 6. Total Engineers */}
          <div
            onClick={() => navigate('/engineers')}
            className="bg-white rounded-lg p-3 border border-[#BFC9BE] flex flex-col justify-between hover:border-[#2563EB] transition duration-150 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-md bg-[#D7E3F9] text-[#2563EB] group-hover:bg-[#2563EB] group-hover:text-white transition flex items-center justify-center shrink-0">
                <HardHat className="h-3.5 w-3.5" />
              </div>
              <span className="text-[10px] font-semibold text-[#535F71] shrink-0">
                {isRTL ? 'پی ای سی' : 'PEC Reg.'}
              </span>
            </div>
            <div className="mt-2.5 min-w-0">
              <span className="text-[10px] font-bold text-[#6F7A70] uppercase tracking-wider block truncate">
                {t('totalEngineers')}
              </span>
              <span className="text-lg font-bold text-[#111C2D] mt-0.5 block ltr-isolate">
                {totalEngineersCount}
              </span>
            </div>
          </div>

          {/* 7. Open Safety Issues */}
          <div
            onClick={() => navigate('/safety')}
            className="bg-white rounded-xl p-3 border border-slate-200/80 flex flex-col justify-between hover:shadow-sm hover:border-rose-300 transition duration-150 cursor-pointer group min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="h-7 w-7 rounded-lg bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition flex items-center justify-center shrink-0">
                <ShieldAlert className="h-3.5 w-3.5" />
              </div>
              <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded shrink-0">
                {isRTL ? 'خطرہ' : 'Risk'}
              </span>
            </div>
            <div className="mt-2.5 min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block truncate">
                {isRTL ? 'سیفٹی مسائل' : 'Safety Issues'}
              </span>
              <span className="text-lg font-bold text-rose-700 mt-0.5 block ltr-isolate">
                {openSafetyIssuesCount}
              </span>
            </div>
          </div>
        </div>
      </CompactDropdownPanel>

      {/* =========================================================================
          SLIM DROPDOWN 2: CONSTRUCTION STAGE OVERVIEW
         ========================================================================= */}
      <CompactDropdownPanel
        config={tabMap.stages}
        isOpen={!!openTabs.stages}
        onToggle={toggleTab}
        isRTL={isRTL}
      >
        <div className="bg-white rounded-xl p-4 border border-slate-200/70">
          <div className="space-y-2.5">
            {stageStats.map((item, idx) => {
              const stageLabelUrdu =
                {
                  Foundation: 'بنیاد (Foundation)',
                  Plinth: 'پلنتھ (Plinth)',
                  Roof: 'چھت و ڈھانچہ (Roof)',
                  Finishing: 'فنشنگ و حوالگی (Finishing)',
                }[item.stage] || item.stage;

              return (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${item.color} shrink-0`} />
                      <span>{isRTL ? stageLabelUrdu : item.stage}</span>
                    </div>
                    <span className="text-slate-900 font-bold flex items-center gap-1">
                      <span className="ltr-isolate">{item.count}</span>
                      <span className="text-[11px] text-slate-400 font-normal">
                        {isRTL ? 'مکانات' : 'Houses'}
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${(item.count / (houses.length || 1)) * 100}%` }}
                      className={`h-full rounded-full ${item.color} transition-all duration-500 min-w-[6px]`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 mt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              {isRTL
                ? 'سرکاری 4 مراحل (15 میل پتھر) کی پیش رفت'
                : 'Official 4-Phase (15-Milestone) Construction Progression'}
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
        </div>
      </CompactDropdownPanel>

      {/* =========================================================================
          SLIM DROPDOWN 3: HOUSE STATUS
         ========================================================================= */}
      <CompactDropdownPanel
        config={tabMap.status}
        isOpen={!!openTabs.status}
        onToggle={toggleTab}
        isRTL={isRTL}
      >
        <div className="bg-white rounded-xl p-4 border border-slate-200/70 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-4 flex justify-center">
            <div className="relative h-32 w-32 flex items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="14" fill="none" stroke="#FBF9F8" strokeWidth="4.2" />
                {statusCounts.completed > 0 && (
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="#0F6B3E"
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
                    stroke="#2563EB"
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
                    stroke="#0F6B3E"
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
                    stroke="#BA1A1A"
                    strokeWidth="4.2"
                    strokeDasharray={`${(statusCounts.rejected / (totalHousesCount || 1)) * 100} 100`}
                    strokeDashoffset={`-${((statusCounts.completed + statusCounts.construction + statusCounts.revisit + statusCounts.approved) / (totalHousesCount || 1)) * 100}`}
                  />
                )}
              </svg>
              <div className="absolute text-center flex flex-col items-center justify-center pointer-events-none">
                <span className="text-lg font-bold text-slate-900 leading-none ltr-isolate">
                  {totalHousesCount}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mt-0.5">
                  {isRTL ? 'کل' : 'Total'}
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-8 space-y-1.5 text-xs">
            {[
              { key: 'completed', label: isRTL ? 'مکمل شدہ' : 'Completed', count: statusCounts.completed, color: 'bg-[#0F6B3E]', tab: 'COMPLETED' },
              { key: 'construction', label: isRTL ? 'زیر تعمیر' : 'Under Construction', count: statusCounts.construction, color: 'bg-[#2563EB]', tab: 'UNDER_CONSTRUCTION' },
              { key: 'revisit', label: isRTL ? 'دوبارہ معائنہ مطلوب' : 'Re-Visit Required', count: statusCounts.revisit, color: 'bg-[#895000]', tab: 'REVISIT' },
              { key: 'approved', label: isRTL ? 'منظور شدہ' : 'Approved', count: statusCounts.approved, color: 'bg-[#0F6B3E]', tab: 'APPROVED' },
              { key: 'rejected', label: isRTL ? 'مسترد شدہ' : 'Rejected', count: statusCounts.rejected, color: 'bg-[#BA1A1A]', tab: 'REJECTED' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(`/houses?tab=${item.tab}`)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 hover:bg-indigo-50/50 border border-slate-100 transition duration-150 cursor-pointer group"
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 group-hover:text-slate-900">
                  <span className={`h-2 w-2 rounded-full ${item.color}`} />
                  <span>{item.label}</span>
                </span>
                <span className="font-bold text-xs text-slate-900 group-hover:text-indigo-700 transition ltr-isolate">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </CompactDropdownPanel>

      {/* =========================================================================
          SLIM DROPDOWN 4: PUNJAB GIS GEOSPATIAL GRID
         ========================================================================= */}
      <CompactDropdownPanel
        config={tabMap.gis}
        isOpen={!!openTabs.gis}
        onToggle={toggleTab}
        isRTL={isRTL}
      >
        <div className="bg-white rounded-xl p-4 border border-slate-200/70">
          <div className="flex justify-end mb-3">
            <button
              type="button"
              onClick={() => navigate('/gis-map')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>{isRTL ? 'مکمل نقشہ' : 'Full GIS Map'}</span>
            </button>
          </div>

          <div className="relative bg-slate-900 rounded-xl p-4 min-h-[250px] border border-slate-800 overflow-hidden flex items-center justify-center">
            <div className="absolute inset-0 opacity-25 bg-[radial-gradient(#6F7A70_1px,transparent_1px)] [background-size:20px_20px]" />

            <div className="relative w-full max-w-lg h-52">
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
                      className={`relative h-7 w-7 rounded-full text-white text-[10px] font-bold flex items-center justify-center shadow-lg border-2 border-white transition-all duration-200 group-hover:scale-125 ${getMarkerColor(
                        h
                      )} ${isSelected ? 'scale-125 ring-4 ring-emerald-400' : ''}`}
                    >
                      <span className="ltr-isolate">{h.progressPct}%</span>
                    </div>
                    <span className="text-[10px] font-semibold bg-slate-900/90 text-white px-2 py-0.5 rounded-md border border-slate-700 mt-1 block whitespace-nowrap text-center shadow-md">
                      {h.district}
                    </span>
                  </div>
                );
              })}
            </div>

            {selectedMapHouse && (
              <div className="absolute bottom-3 left-3 right-3 bg-slate-900/95 backdrop-blur-md p-3 rounded-xl border border-slate-700/80 shadow-2xl z-30 flex items-center justify-between gap-3 text-white">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="h-9 w-9 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center justify-center shrink-0">
                    <Home className="h-4 w-4" />
                  </div>
                  <div className="truncate">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-emerald-300 ltr-isolate">
                        {selectedMapHouse.id}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-white/10 text-slate-200">
                        {selectedMapHouse.stage}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-white truncate">
                      {selectedMapHouse.ownerName} • {selectedMapHouse.district}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/houses?highlight=${selectedMapHouse.id}`)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition cursor-pointer"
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

          <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100 text-xs font-semibold text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600" /> {isRTL ? 'مکمل شدہ' : 'Completed'}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-600" /> {isRTL ? 'زیر تعمیر' : 'Under Construction'}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> {isRTL ? 'زیر التواء منظوری' : 'Pending Approval'}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-600" /> {isRTL ? 'زیادہ سیفٹی خطرہ' : 'High Safety Risk'}
            </span>
          </div>
        </div>
      </CompactDropdownPanel>

      {/* =========================================================================
          SLIM DROPDOWN 5: LIVE ALERTS & HAZARDS HUB
         ========================================================================= */}
      <CompactDropdownPanel
        config={tabMap.alerts}
        isOpen={!!openTabs.alerts}
        onToggle={toggleTab}
        isRTL={isRTL}
      >
        <div className="bg-white rounded-xl p-4 border border-slate-200/70 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-600 uppercase tracking-wider">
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
                  className="p-3 rounded-xl bg-rose-50/40 hover:bg-rose-50 border border-rose-200/60 transition cursor-pointer flex items-start gap-2.5"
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
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-500">
                  {isRTL ? 'کوئی فعال سیفٹی مسئلہ نہیں ہے۔' : 'No active safety incidents reported.'}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-600 uppercase tracking-wider">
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
              {(essInspections || []).filter((e) => e.status !== 'CLEARED' || e.noCount > 0).slice(0, 2).map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate('/environmental')}
                  className="p-3 rounded-xl bg-amber-50/50 hover:bg-amber-50 border border-amber-200/60 transition cursor-pointer flex items-start gap-2.5"
                >
                  <div className="h-7 w-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                    <ThermometerSun className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {item.houseId} — ESS Alert ({item.score}%)
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 ltr-isolate">
                        {item.district || 'Punjab'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">
                      {item.noCount} rejected safeguards • {item.stage}
                    </p>
                  </div>
                </div>
              ))}
              {(essInspections || []).filter((e) => e.status !== 'CLEARED' || e.noCount > 0).length === 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-500">
                  {isRTL ? 'کوئی ماحولیاتی یا حفاظتی انتباہ ریکارڈ نہیں ہے۔' : 'No active environmental advisories recorded.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </CompactDropdownPanel>

      {/* =========================================================================
          SLIM DROPDOWN 6: RECENT FIELD ENGINEER VISITS & INSPECTIONS
         ========================================================================= */}
      <CompactDropdownPanel
        config={tabMap.visits}
        isOpen={!!openTabs.visits}
        onToggle={toggleTab}
        isRTL={isRTL}
      >
        <div className="bg-white rounded-xl p-4 border border-slate-200/70">
          <div className="flex justify-end mb-3">
            <button
              type="button"
              onClick={() => navigate('/engineer-visits')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
            >
              {isRTL ? 'تمام دورے دیکھیں' : 'Manage All Visits'}
            </button>
          </div>

          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full text-xs min-w-[620px]">
              <thead>
                <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className={`py-2.5 px-3.5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان' : 'House'}</th>
                  <th className={`py-2.5 px-3.5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر' : 'Engineer'}</th>
                  <th className={`py-2.5 px-3.5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'دورے کی نوعیت' : 'Visit Type'}</th>
                  <th className={`py-2.5 px-3.5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تاریخ و وقت' : 'Date & Time'}</th>
                  <th className={`py-2.5 px-3.5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                  <th className={`py-2.5 px-3.5 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائی' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEFF]">
                {visits.slice(0, 5).map((v) => {
                  const visitTypeUrdu =
                    {
                      'Safety Inspection': 'سیفٹی معائنہ',
                      'Final Inspection': 'حتمی معائنہ',
                      'Construction Inspection': 'تعمیراتی معائنہ',
                      'Progress Verification': 'پیش رفت کی تصدیق',
                    }[v.visitType] || v.visitType;

                  return (
                    <tr key={v.id} className="h-[40px] hover:bg-[#F0F3FF] transition">
                      <td className="py-2.5 px-3.5">
                        <div className="font-bold text-emerald-700 ltr-isolate">{v.houseId}</div>
                        <div className="text-[11px] text-slate-500">{v.houseAddress}</div>
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-800">{v.engineerName}</td>
                      <td className="py-2.5 px-3.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          {isRTL ? visitTypeUrdu : v.visitType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-600 font-medium">
                        <div className="flex flex-col gap-0.5">
                          <div className="font-bold text-slate-800 ltr-isolate">{v.visitDate}</div>
                          <div className="text-[11px] text-slate-400 ltr-isolate">{v.visitTime}</div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5">
                        {v.status === 'Completed' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <Check className="h-3 w-3" /> {isRTL ? 'مکمل' : 'Completed'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="h-3 w-3" /> {isRTL ? 'شیڈول شدہ' : 'Scheduled'}
                          </span>
                        )}
                      </td>
                      <td className={`py-2.5 px-3.5 ${isRTL ? 'text-left' : 'text-right'}`}>
                        <button
                          type="button"
                          onClick={() => navigate(`/engineer-visits?visitId=${v.id}`)}
                          className="px-2.5 py-1 bg-white border border-slate-200 hover:border-teal-300 text-slate-700 text-xs font-semibold rounded-lg transition cursor-pointer"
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
        </div>
      </CompactDropdownPanel>

      {/* =========================================================================
          SLIM DROPDOWN 7: RECENT ADMIN & SYSTEM ACTIVITY
         ========================================================================= */}
      <CompactDropdownPanel
        config={tabMap.activity}
        isOpen={!!openTabs.activity}
        onToggle={toggleTab}
        isRTL={isRTL}
        fullWidth
      >
        <div className="bg-white rounded-xl p-4 border border-slate-200/70">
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
        </div>
      </CompactDropdownPanel>
      </div>
    </div>
  );
};

export default Dashboard;
