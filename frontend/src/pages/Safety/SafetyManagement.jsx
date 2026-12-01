import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { generateDomainPdf } from '../../utils/pdfGenerator';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Plus,
  Search,
  Filter,
  Eye,
  Check,
  X,
  HardHat,
  RotateCcw,
  Camera,
  ShieldCheck,
  UserCheck,
  MapPin,
  Clock,
  ArrowRight,
  Sparkles,
  Download,
  ChevronDown,
  ChevronsUpDown,
  BarChart3
} from 'lucide-react';

const CompactSafetyTab = ({
  id,
  isOpen,
  onToggle,
  title,
  subtitle,
  badge,
  icon: Icon,
  iconClass,
  badgeClass,
  accentClass,
  isRTL,
  children,
}) => (
  <div
    className={`rounded-xl overflow-hidden border bg-white transition-all duration-150 ${
      isOpen
        ? 'border-slate-300/90 shadow-xs'
        : 'border-slate-200/80 shadow-2xs hover:border-slate-300/80'
    }`}
  >
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-expanded={isOpen}
      className={`w-full px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 sm:gap-3 bg-white hover:bg-slate-50/70 transition-colors duration-150 cursor-pointer border-l-[3px] ${accentClass} ${
        isRTL ? 'text-right border-l-0 border-r-[3px]' : 'text-left'
      }`}
    >
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
        <span className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${iconClass}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 truncate min-w-0">
          {title}
        </h2>
        {subtitle && (
          <span className="hidden lg:inline text-xs text-slate-400 font-normal truncate">
            — {subtitle}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {badge && (
          <span className={`hidden sm:inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${badgeClass}`}>
            <span className="ltr-isolate">{badge}</span>
          </span>
        )}
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-slate-700' : ''
          }`}
        />
      </div>
    </button>

    {isOpen && (
      <div className="p-4 sm:p-5 bg-slate-50/35 border-t border-slate-100">{children}</div>
    )}
  </div>
);

export const SafetyManagement = () => {
  const { t, isRTL } = useLanguage();
  const {
    safetyIssues,
    houses,
    engineers,
    resolveSafetyIssue,
    assignSafetyIssue,
    logSafetyViolation
  } = useDashboardData();

  const [activeSeverity, setActiveSeverity] = useState('ALL');
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [openSections, setOpenSections] = useState({ kpis: true, incidents: true });

  const toggleSection = (id) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const anySectionOpen = openSections.kpis || openSections.incidents;
  const toggleAllSections = () => {
    const next = !anySectionOpen;
    setOpenSections({ kpis: next, incidents: next });
  };

  // Modals
  const [isLogViolationModalOpen, setIsLogViolationModalOpen] = useState(false);
  const [assignEngineerModalIssue, setAssignEngineerModalIssue] = useState(null);
  const [selectedEngineerName, setSelectedEngineerName] = useState(engineers[0]?.name || '');
  const [selectedIssueDetail, setSelectedIssueDetail] = useState(null);
  const [resolveModalIssue, setResolveModalIssue] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Log Violation Form State
  const [violationForm, setViolationForm] = useState({
    houseId: houses[0]?.id || '',
    issueType: 'Missing safety helmet (PPE)',
    severity: 'High',
    assignedEngineer: engineers[0]?.name || '',
    description: '',
    photoUrl: '',
  });

  const totalOpen = safetyIssues.filter((s) => s.status === 'Open').length;
  const criticalCount = safetyIssues.filter((s) => s.severity === 'Critical' && s.status === 'Open').length;
  const resolvedCount = safetyIssues.filter((s) => s.status === 'Resolved').length;
  const totalReports = safetyIssues.length;
  const complianceRate = totalReports > 0 ? Math.round((resolvedCount / totalReports) * 100) : 0;

  const filteredIssues = safetyIssues.filter((s) => {
    if (activeSeverity !== 'ALL' && s.severity !== activeSeverity) return false;
    if (activeStatus === 'OPEN' && s.status !== 'Open') return false;
    if (activeStatus === 'RESOLVED' && s.status !== 'Resolved') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        s.id.toLowerCase().includes(q) ||
        s.houseId.toLowerCase().includes(q) ||
        s.issueType.toLowerCase().includes(q) ||
        s.assignedEngineer.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleLogViolationSubmit = async (e) => {
    e.preventDefault();
    const targetHouse = houses.find((h) => h.id === violationForm.houseId) || houses[0];
    if (!targetHouse) {
      alert('Please register a house first before logging a safety incident.');
      return;
    }
    await logSafetyViolation({
      houseId: targetHouse.id,
      houseAddress: targetHouse.address,
      issueType: violationForm.issueType,
      severity: violationForm.severity,
      assignedEngineer: violationForm.assignedEngineer,
      description: violationForm.description,
      photoUrl: '',
    });
    setIsLogViolationModalOpen(false);
    setViolationForm({
      houseId: houses[0]?.id || '',
      issueType: 'Missing safety helmet (PPE)',
      severity: 'High',
      assignedEngineer: engineers[0]?.name || '',
      description: '',
      photoUrl: '',
    });
  };

  const handleAssignEngineerSubmit = (e) => {
    e.preventDefault();
    if (assignEngineerModalIssue && selectedEngineerName) {
      assignSafetyIssue(assignEngineerModalIssue.id, selectedEngineerName);
      setAssignEngineerModalIssue(null);
    }
  };

  const handleResolveSubmit = (e) => {
    e.preventDefault();
    if (resolveModalIssue) {
      resolveSafetyIssue(resolveModalIssue.id, resolutionNotes);
      setResolveModalIssue(null);
      setResolutionNotes('');
      if (selectedIssueDetail?.id === resolveModalIssue.id) {
        setSelectedIssueDetail(null);
      }
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Header */}
      <div className="bg-white rounded-2xl px-5 py-4 border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200/80 uppercase tracking-wider">
              {isRTL ? 'زیرو ٹالرینس پروٹوکول' : 'Zero Tolerance Protocol'}
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-1">
            {isRTL ? 'سیفٹی اور ماحولیاتی تحفظ (HSE)' : 'Safety & HSE Management'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRTL
              ? 'سائٹ پر حفاظتی خطرات، حفاظتی سامان کی جانچ اور فوری اصلاحی احکامات'
              : 'Monitor HSE hazards, site PPE compliance, scaffolding integrity, and dispatch immediate rectification orders'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAllSections}
            className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ChevronsUpDown className="h-3.5 w-3.5 text-slate-500" />
            <span>
              {anySectionOpen
                ? isRTL ? 'سب چھپائیں' : 'Collapse All'
                : isRTL ? 'سب کھولیں' : 'Expand All'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              generateDomainPdf({
                domain: 'SAFETY',
                safetyIssues: filteredIssues,
                districtFilter: activeSeverity === 'ALL' ? 'All Severity Levels' : `${activeSeverity} Severity`,
                dateRange: 'All Open & Closed'
              });
            }}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-rose-600" />
            <span>{isRTL ? 'سیفٹی رپورٹ پی ڈی ایف' : 'Export Safety Dossier'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLogViolationModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isRTL ? 'سیفٹی مسئلہ درج کریں' : 'Log Safety Incident'}</span>
          </button>
        </div>
      </div>

      {/* Slim Dropdown 1: Top 4 KPI Metrics */}
      <CompactSafetyTab
        id="kpis"
        isOpen={!!openSections.kpis}
        onToggle={toggleSection}
        icon={BarChart3}
        accentClass="border-l-rose-500"
        iconClass="bg-rose-50 text-rose-700"
        badgeClass="bg-rose-50 text-rose-800 border border-rose-200/70"
        title={isRTL ? 'حفاظتی اعداد و شمار' : 'HSE Safety Overview'}
        subtitle={isRTL ? 'فعال خطرات، بندش کے احکامات اور تعمیل' : 'Open incidents, stop-work & compliance index'}
        badge={`${totalOpen} ${isRTL ? 'فعال' : 'Active'}`}
        isRTL={isRTL}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs hover:border-amber-200 transition flex items-center gap-3.5">
            <div className="h-12 min-w-[3.25rem] px-2.5 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{totalOpen}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {isRTL ? 'زیر کارروائی مسائل' : 'Open Incidents'}
              </span>
              <span className="text-sm font-bold text-slate-900 block mt-0.5">
                {isRTL ? 'فعال مسائل' : 'Active Cases'}
              </span>
              <span className="text-[11px] text-amber-700 font-medium block mt-0.5">
                {isRTL ? 'فوری کارروائی درکار' : 'Field Action Required'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs hover:border-rose-200 transition flex items-center gap-3.5">
            <div className="h-12 min-w-[3.25rem] px-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200/80 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{criticalCount}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {isRTL ? 'کام روکنے کے احکامات' : 'Stop-Work Orders'}
              </span>
              <span className="text-sm font-bold text-slate-900 block mt-0.5">
                {isRTL ? 'شدید خطرہ' : 'Critical Priority'}
              </span>
              <span className="text-[11px] text-rose-600 font-medium block mt-0.5">
                {isRTL ? 'فوری خطرہ ختم کریں' : 'Immediate Hazard Clearance'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs hover:border-emerald-200 transition flex items-center gap-3.5">
            <div className="h-12 min-w-[3.25rem] px-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{resolvedCount}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {isRTL ? 'حل شدہ مسائل' : 'Rectified & Closed'}
              </span>
              <span className="text-sm font-bold text-slate-900 block mt-0.5">
                {isRTL ? 'تصدیق شدہ مسائل' : 'Resolved Issues'}
              </span>
              <span className="text-[11px] text-emerald-700 font-medium block mt-0.5">
                {isRTL ? 'انجینئرز سے تصدیق شدہ' : 'Audit Verified by Engineers'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs hover:border-purple-200 transition flex items-center gap-3.5">
            <div className="h-12 min-w-[4.25rem] px-2.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200/80 flex items-center justify-center shrink-0">
              <span className="text-base font-bold leading-none ltr-isolate">
                {totalReports > 0 ? `${complianceRate}%` : '0%'}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {isRTL ? 'سیفٹی انڈیکس' : 'HSE Resolution Rate'}
              </span>
              <span className="text-sm font-bold text-slate-900 block mt-0.5">
                {totalReports > 0 ? (isRTL ? 'حل شدہ شرح' : 'Verified Closure') : (isRTL ? 'کوئی ڈیٹا نہیں' : 'No Incidents Yet')}
              </span>
              <span className="text-[11px] text-purple-700 font-medium block mt-0.5">
                {totalReports > 0 ? `${resolvedCount} / ${totalReports} closed` : (isRTL ? 'ڈیٹا بیس سے منسلک' : 'Live from Database')}
              </span>
            </div>
          </div>
        </div>
      </CompactSafetyTab>

      {/* Slim Dropdown 2: Filter Toolbar + Safety Issues Grid */}
      <CompactSafetyTab
        id="incidents"
        isOpen={!!openSections.incidents}
        onToggle={toggleSection}
        icon={ShieldAlert}
        accentClass="border-l-amber-500"
        iconClass="bg-amber-50 text-amber-700"
        badgeClass="bg-slate-100 text-slate-700 border border-slate-200/80"
        title={isRTL ? 'حفاظتی واقعات اور نقائص' : 'Safety Incidents & Defects Register'}
        subtitle={isRTL ? 'تلاش، فلٹر اور اصلاحی کارروائیاں' : 'Filter incidents, view evidence & dispatch actions'}
        badge={`${filteredIssues.length} ${isRTL ? 'ریکارڈ' : 'Items'}`}
        isRTL={isRTL}
      >
        <div className="space-y-4">
          {/* Filter Toolbar */}
          <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className={`h-4 w-4 text-slate-400 absolute ${isRTL ? 'right-3.5' : 'left-3.5'} top-2.5 pointer-events-none`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isRTL ? 'خطرے کی نوعیت، مکان نمبر یا انجینئر سے تلاش کریں...' : 'Search hazard type, house ID, engineer...'}
                className={`w-full ${isRTL ? 'pr-10 pl-4' : 'pl-10 pr-4'} py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-rose-500/15 focus:border-rose-400 text-slate-800 font-medium transition`}
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end overflow-x-auto pb-1 sm:pb-0">
              <div className="flex items-center gap-1 shrink-0">
                {[
                  { id: 'ALL', label: isRTL ? 'تمام درجات' : 'All Severities' },
                  { id: 'Critical', label: isRTL ? 'شدید خطرہ' : 'Critical' },
                  { id: 'High', label: isRTL ? 'زیادہ خطرہ' : 'High' },
                  { id: 'Medium', label: isRTL ? 'درمیانہ' : 'Medium' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSeverity(tab.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      activeSeverity === tab.id
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="h-5 w-[1px] bg-slate-200 mx-1 hidden sm:block" />

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveStatus('ALL')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    activeStatus === 'ALL' ? 'bg-slate-100 text-slate-900 border border-slate-300' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {isRTL ? 'تمام' : 'All'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStatus('OPEN')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    activeStatus === 'OPEN' ? 'bg-rose-50 text-rose-900 border border-rose-200' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {isRTL ? 'زیر التواء' : 'Open'} (<span className="ltr-isolate">{totalOpen}</span>)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStatus('RESOLVED')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    activeStatus === 'RESOLVED' ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {isRTL ? 'حل شدہ' : 'Resolved'} (<span className="ltr-isolate">{resolvedCount}</span>)
                </button>
              </div>
            </div>
          </div>

          {/* Safety Issues Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {filteredIssues.map((issue) => (
              <div
                key={issue.id}
                className={`bg-white rounded-2xl p-4 border shadow-2xs flex flex-col justify-between space-y-3.5 hover:shadow-sm transition duration-150 ${
                  issue.severity === 'Critical' && issue.status === 'Open'
                    ? 'border-rose-200 ring-1 ring-rose-100'
                    : 'border-slate-200/80'
                }`}
              >
                <div className="space-y-2.5">
                  {/* Header */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-lg border border-slate-200 ltr-isolate">
                      {issue.id}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          issue.severity === 'Critical'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : issue.severity === 'High'
                            ? 'bg-orange-50 text-orange-800 border border-orange-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {issue.severity}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          issue.status === 'Resolved'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {issue.status}
                      </span>
                    </div>
                  </div>

                  {/* Title & House */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">{issue.issueType}</h3>
                    <div className="text-xs font-semibold text-slate-600 mt-0.5 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                      <span className="truncate">{issue.houseId} — {issue.houseAddress}</span>
                    </div>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{issue.description}</p>

                  {/* Photo Evidence Preview */}
                  {issue.photoUrl && (
                    <div
                      className="rounded-xl overflow-hidden h-36 border border-slate-200 relative group cursor-pointer"
                      onClick={() => setSelectedIssueDetail(issue)}
                    >
                      <img src={issue.photoUrl} alt="Safety Evidence" className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                      <div className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white font-bold text-xs gap-1.5 backdrop-blur-2xs">
                        <Eye className="h-4 w-4" /> <span>View Evidence Photo</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Actions & Assigned Engineer */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-medium">Assigned Officer:</span>
                    <span className="font-bold text-slate-900 truncate max-w-[170px]">{issue.assignedEngineer}</span>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    {issue.status === 'Open' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setResolveModalIssue(issue)}
                          className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                          <span>Mark Resolved</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAssignEngineerModalIssue(issue);
                            setSelectedEngineerName(issue.assignedEngineer || engineers[0]?.name);
                          }}
                          className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition cursor-pointer"
                          title="Reassign Engineer"
                        >
                          <UserCheck className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <div className="w-full py-2 bg-emerald-50 text-emerald-800 text-center text-xs font-bold rounded-xl border border-emerald-200 flex items-center justify-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        <span>Rectified & Closed</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CompactSafetyTab>

      {/* MODAL 1: LOG SAFETY VIOLATION */}
      {isLogViolationModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex-1 pr-3">
                <h3 className="text-base font-black text-slate-900 flex items-center justify-between gap-2">
                  <span>Log Safety Incident / Defect</span>
                  <span className="text-sm font-bold text-slate-500">(حفاظتی خرابی / واقعہ درج کریں)</span>
                </h3>
                <p className="text-xs text-slate-500">Field HSE Non-Compliance Record (سائٹ حفاظتی خلاف ورزی کا ریکارڈ)</p>
              </div>
              <button
                onClick={() => setIsLogViolationModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleLogViolationSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    <span>Select House Site</span>
                    <span className="font-semibold text-slate-500 normal-case">(گھر منتخب کریں)</span>
                  </label>
                  <select
                    value={violationForm.houseId}
                    onChange={(e) => setViolationForm({ ...violationForm, houseId: e.target.value })}
                    required
                    className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800"
                  >
                    {houses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id} — {h.ownerName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    <span>Severity Level</span>
                    <span className="font-semibold text-slate-500 normal-case">(شدت کی سطح)</span>
                  </label>
                  <select
                    value={violationForm.severity}
                    onChange={(e) => setViolationForm({ ...violationForm, severity: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800"
                  >
                    <option value="Critical">Critical — Immediate Stop Work (انتہائی سنگین / فوری کام بند)</option>
                    <option value="High">High Severity (زیادہ سنگین)</option>
                    <option value="Medium">Medium Severity (درمیانی شدت)</option>
                    <option value="Low">Low / Advisory (کم / ہدایتی)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    <span>Safety Issue Type</span>
                    <span className="font-semibold text-slate-500 normal-case">(حفاظتی مسئلے کی قسم)</span>
                  </label>
                  <select
                    value={violationForm.issueType}
                    onChange={(e) => setViolationForm({ ...violationForm, issueType: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800"
                  >
                    <option value="Missing safety helmet (PPE)">Missing safety helmet (PPE) (بغیر ہیلمٹ)</option>
                    <option value="Missing PPE">Missing PPE (حفاظتی سامان غائب)</option>
                    <option value="Unsafe scaffolding">Unsafe scaffolding (غیر محفوظ مچان)</option>
                    <option value="Electrical hazard">Electrical hazard (بجلی کا خطرہ)</option>
                    <option value="Working at height without harness">Working at height without harness (بغیر بیلٹ بلندی پر کام)</option>
                    <option value="Unsafe material storage">Unsafe material storage (سامان کی غیر محفوظ ذخیرہ اندوزی)</option>
                  </select>
                </div>

                <div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    <span>Assigned Field Officer</span>
                    <span className="font-semibold text-slate-500 normal-case">(متعلقہ فیلڈ افسر)</span>
                  </label>
                  <select
                    value={violationForm.assignedEngineer}
                    onChange={(e) => setViolationForm({ ...violationForm, assignedEngineer: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800"
                  >
                    {engineers.map((eng) => (
                      <option key={eng.id} value={eng.name}>{eng.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  <span>Incident Description</span>
                  <span className="font-semibold text-slate-500 normal-case">(واقعے کی تفصیل)</span>
                </label>
                <textarea
                  value={violationForm.description}
                  onChange={(e) => setViolationForm({ ...violationForm, description: e.target.value })}
                  placeholder="Describe observed hazard on site..."
                  rows={2}
                  required
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLogViolationModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel (منسوخ کریں)
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer"
                >
                  Log Incident (واقعہ درج کریں)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: RESOLVE INCIDENT */}
      {resolveModalIssue && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-emerald-800 flex items-center justify-between gap-2 flex-1 pr-3">
                <span>Mark Issue Resolved: {resolveModalIssue.id}</span>
                <span className="text-xs font-bold text-emerald-700">(مسئلہ حل قرار دیں)</span>
              </h3>
              <button
                onClick={() => setResolveModalIssue(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} className="space-y-3.5">
              <div>
                <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  <span>Corrective Action Notes</span>
                  <span className="font-semibold text-slate-500 normal-case">(اصلاحی اقدام کی تفصیل)</span>
                </label>
                <textarea
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="e.g. Scaffolding planks secured with steel clamps; helmets distributed."
                  rows={3}
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResolveModalIssue(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel (منسوخ کریں)
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer"
                >
                  Confirm Resolution (حل کی تصدیق کریں)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REASSIGN ENGINEER */}
      {assignEngineerModalIssue && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center justify-between gap-2 flex-1 pr-3">
                <span>Reassign Rectification Officer</span>
                <span className="text-xs font-bold text-slate-500">(افسر تبدیل کریں)</span>
              </h3>
              <button
                onClick={() => setAssignEngineerModalIssue(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAssignEngineerSubmit} className="space-y-4">
              <div>
                <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  <span>Select Field Engineer</span>
                  <span className="font-semibold text-slate-500 normal-case">(فیلڈ انجینئر منتخب کریں)</span>
                </label>
                <select
                  value={selectedEngineerName}
                  onChange={(e) => setSelectedEngineerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800"
                >
                  {engineers.map((eng) => (
                    <option key={eng.id} value={eng.name}>{eng.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignEngineerModalIssue(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel (منسوخ کریں)
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer"
                >
                  Assign Officer (افسر تفویض کریں)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: FULL EVIDENCE PHOTO VIEWER */}
      {selectedIssueDetail && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full border border-slate-200 shadow-2xl p-6 space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex-1 pr-3">
                <h3 className="text-base font-black text-slate-900 flex items-center justify-between gap-2">
                  <span>{selectedIssueDetail.issueType}</span>
                  <span className="text-xs font-bold text-slate-500">(ثبوت کی تصویر)</span>
                </h3>
                <span className="text-xs font-mono text-orange-700 font-bold">{selectedIssueDetail.houseId}</span>
              </div>
              <button
                onClick={() => setSelectedIssueDetail(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden max-h-[350px] border border-slate-200">
              <img src={selectedIssueDetail.photoUrl} alt="Full Evidence" className="w-full h-full object-cover" />
            </div>

            <p className="text-xs text-slate-600">{selectedIssueDetail.description}</p>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedIssueDetail(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
              >
                Close Evidence (بند کریں)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
