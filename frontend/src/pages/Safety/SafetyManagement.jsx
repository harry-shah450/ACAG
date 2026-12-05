import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { generateDomainPdf } from '../../utils/pdfGenerator';
import { BilingualLabel, BilingualTitle } from '../../components/common/BilingualLabel';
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
  iconBoxClass,
  badgeClass,
  isRTL,
  children,
}) => (
  <div
    className={`rounded-[8px] overflow-hidden border bg-white shadow-[0_4px_12px_rgba(0,0,0,0.05)] transition-all duration-150 ${
      isOpen
        ? 'border-[#00512C] shadow-sm'
        : 'border-[#BFC9BE] hover:border-[#00512C]'
    }`}
  >
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-expanded={isOpen}
      className={`w-full px-3.5 py-2 min-h-[48px] flex items-center justify-between gap-2.5 bg-white hover:bg-[#F0F3FF]/40 transition-colors duration-150 cursor-pointer ${
        isRTL ? 'text-right' : 'text-left'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 text-white ${iconBoxClass}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-semibold tracking-tight text-[#111C2D] leading-snug">
            {title}
          </div>
          {subtitle && (
            <div className="text-[11.5px] text-[#6F7A70] font-normal leading-snug">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {badge && (
          <span className={`hidden sm:inline-block px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${badgeClass}`}>
            <span className="ltr-isolate">{badge}</span>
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

export const SafetyManagement = () => {
  const { t, isRTL } = useLanguage();
  const {
    safetyIssues,
    houses,
    engineers,
    resolveSafetyIssue,
    assignSafetyIssue,
    logSafetyViolation,
    showToast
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
  const [violationErrors, setViolationErrors] = useState({});

  // Log Violation Form State
  const [violationForm, setViolationForm] = useState({
    houseId: houses[0]?.id || '',
    issueType: 'Missing safety helmet / PPE (Advisory)',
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

  const formatIncidentDate = (val) => {
    if (!val) return '—';
    const raw = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleString('en-PK', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const filteredIssues = safetyIssues.filter((s) => {
    if (activeSeverity !== 'ALL' && s.severity !== activeSeverity) return false;
    if (activeStatus === 'OPEN' && s.status !== 'Open') return false;
    if (activeStatus === 'RESOLVED' && s.status !== 'Resolved') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        (s.id || '').toLowerCase().includes(q) ||
        (s.houseId || '').toLowerCase().includes(q) ||
        (s.houseAddress || '').toLowerCase().includes(q) ||
        (s.issueType || '').toLowerCase().includes(q) ||
        (s.assignedEngineer || '').toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleLogViolationSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!violationForm.houseId) errs.houseId = true;
    if (!violationForm.severity) errs.severity = true;
    if (!violationForm.issueType) errs.issueType = true;
    if (!violationForm.assignedEngineer) errs.assignedEngineer = true;
    if (!violationForm.description || !violationForm.description.trim()) errs.description = true;

    if (Object.keys(errs).length > 0) {
      setViolationErrors(errs);
      return;
    }

    const targetHouse = houses.find((h) => h.id === violationForm.houseId) || houses[0];
    if (!targetHouse) {
      showToast('Please register a house first before logging a safety incident.', 'warning');
      return;
    }
    await logSafetyViolation({
      houseId: targetHouse.id,
      houseAddress: targetHouse.address,
      issueType: violationForm.issueType,
      severity: violationForm.severity,
      assignedEngineer: violationForm.assignedEngineer,
      description: violationForm.description.trim(),
      photoUrl: '',
    });
    setViolationErrors({});
    setIsLogViolationModalOpen(false);
    setViolationForm({
      houseId: houses[0]?.id || '',
      issueType: 'Missing safety helmet / PPE (Advisory)',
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
    if (!resolutionNotes || !resolutionNotes.trim()) {
      setViolationErrors((prev) => ({ ...prev, resolutionNotes: true }));
      return;
    }
    if (resolveModalIssue) {
      resolveSafetyIssue(resolveModalIssue.id, resolutionNotes.trim());
      setResolveModalIssue(null);
      setResolutionNotes('');
      setViolationErrors((prev) => ({ ...prev, resolutionNotes: false }));
      if (selectedIssueDetail?.id === resolveModalIssue.id) {
        setSelectedIssueDetail(null);
      }
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Executive Header Strip */}
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0F6B3E] text-[#F0F3FF] border border-white/20 uppercase tracking-wider">
              {isRTL ? 'زیرو ٹالرینس پروٹوکول' : 'Zero Tolerance Protocol'}
            </span>
          </div>
          <h1 className="text-lg font-bold text-white tracking-tight mt-1">
            {isRTL ? 'سیفٹی اور ماحولیاتی تحفظ (HSE)' : 'Safety & HSE Management'}
          </h1>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {isRTL
              ? 'سائٹ پر حفاظتی خطرات، حفاظتی سامان کی جانچ اور فوری اصلاحی احکامات'
              : 'Monitor HSE hazards, site PPE compliance, structural checks, and dispatch immediate rectification orders'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAllSections}
            className="px-3 py-1.5 rounded-md bg-[#0F6B3E] hover:bg-[#0F6B3E]/80 text-white border border-white/20 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ChevronsUpDown className="h-3.5 w-3.5 text-[#95E9B0]" />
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
              showToast('Safety compliance PDF report generated.');
            }}
            className="px-3 py-1.5 rounded-md bg-white hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#00512C]" />
            <span>{isRTL ? 'سیفٹی رپورٹ پی ڈی ایف' : 'Export Safety Dossier'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLogViolationModalOpen(true)}
            className="px-3.5 py-1.5 rounded-md bg-[#BA1A1A] hover:bg-red-800 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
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
        iconBoxClass="bg-[#BA1A1A]"
        badgeClass="bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/35"
        title={isRTL ? 'حفاظتی اعداد و شمار' : 'HSE Safety Overview'}
        subtitle={isRTL ? 'فعال خطرات، بندش کے احکامات اور تعمیل' : 'Open incidents, stop-work & compliance index'}
        badge={`${totalOpen} ${isRTL ? 'فعال' : 'Active'}`}
        isRTL={isRTL}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
          <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] hover:border-[#895000] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#FFDCBD] text-[#895000] border border-[#FCD34D] flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{totalOpen}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
                {isRTL ? 'زیر کارروائی مسائل' : 'Open Incidents'}
              </span>
              <span className="text-sm font-bold text-[#111C2D] block mt-0.5">
                {isRTL ? 'فعال مسائل' : 'Active Cases'}
              </span>
              <span className="text-[11px] text-[#895000] font-medium block mt-0.5">
                {isRTL ? 'فوری کارروائی درکار' : 'Field Action Required'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] hover:border-[#BA1A1A] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/35 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{criticalCount}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
                {isRTL ? 'کام روکنے کے احکامات' : 'Stop-Work Orders'}
              </span>
              <span className="text-sm font-bold text-[#111C2D] block mt-0.5">
                {isRTL ? 'شدید خطرہ' : 'Critical Priority'}
              </span>
              <span className="text-[11px] text-[#BA1A1A] font-medium block mt-0.5">
                {isRTL ? 'فوری خطرہ ختم کریں' : 'Immediate Hazard Clearance'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] hover:border-[#0F6B3E] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0] flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{resolvedCount}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
                {isRTL ? 'حل شدہ مسائل' : 'Rectified & Closed'}
              </span>
              <span className="text-sm font-bold text-[#111C2D] block mt-0.5">
                {isRTL ? 'تصدیق شدہ مسائل' : 'Resolved Issues'}
              </span>
              <span className="text-[11px] text-[#0F6B3E] font-medium block mt-0.5">
                {isRTL ? 'انجینئرز سے تصدیق شدہ' : 'Audit Verified by Engineers'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] hover:border-[#00512C] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[4rem] px-2.5 rounded-md bg-[#F0F3FF] text-[#00512C] border border-[#95E9B0] flex items-center justify-center shrink-0">
              <span className="text-base font-bold leading-none ltr-isolate">
                {totalReports > 0 ? `${complianceRate}%` : '0%'}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
                {isRTL ? 'سیفٹی انڈیکس' : 'HSE Resolution Rate'}
              </span>
              <span className="text-sm font-bold text-[#111C2D] block mt-0.5">
                {totalReports > 0 ? (isRTL ? 'حل شدہ شرح' : 'Verified Closure') : (isRTL ? 'کوئی ڈیٹا نہیں' : 'No Incidents Yet')}
              </span>
              <span className="text-[11px] text-[#0F6B3E] font-medium block mt-0.5">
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
        iconBoxClass="bg-[#895000]"
        badgeClass="bg-[#F0F3FF] text-[#3F4941] border border-[#BFC9BE]"
        title={isRTL ? 'حفاظتی واقعات اور نقائص' : 'Safety Incidents & Defects Register'}
        subtitle={isRTL ? 'تلاش، فلٹر اور اصلاحی کارروائیاں' : 'Filter incidents, view evidence & dispatch actions'}
        badge={`${filteredIssues.length} ${isRTL ? 'ریکارڈ' : 'Items'}`}
        isRTL={isRTL}
      >
        <div className="space-y-4">
          {/* Filter Toolbar */}
          <div className="bg-white p-3 rounded-[8px] border border-[#BFC9BE] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className={`h-4 w-4 text-[#6F7A70] absolute ${isRTL ? 'right-3' : 'left-3'} top-2 pointer-events-none`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isRTL ? 'خطرے کی نوعیت، مکان نمبر یا انجینئر سے تلاش کریں...' : 'Search hazard type, house ID, engineer...'}
                className={`w-full ${isRTL ? 'pr-9 pl-4' : 'pl-9 pr-4'} py-1.5 text-xs bg-white border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] transition`}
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
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      activeSeverity === tab.id
                        ? 'bg-[#00512C] text-white'
                        : 'bg-[#F0F3FF] border border-[#BFC9BE] text-[#3F4941] hover:bg-[#FBF9F8]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="h-5 w-[1px] bg-[#BFC9BE] mx-1 hidden sm:block" />

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveStatus('ALL')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                    activeStatus === 'ALL' ? 'bg-[#00512C] text-white' : 'text-[#3F4941] hover:bg-[#FBF9F8]'
                  }`}
                >
                  {isRTL ? 'تمام' : 'All'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStatus('OPEN')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                    activeStatus === 'OPEN' ? 'bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/35' : 'text-[#3F4941] hover:bg-[#FBF9F8]'
                  }`}
                >
                  {isRTL ? 'زیر التواء' : 'Open'} (<span className="ltr-isolate">{totalOpen}</span>)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStatus('RESOLVED')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                    activeStatus === 'RESOLVED' ? 'bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]' : 'text-[#3F4941] hover:bg-[#FBF9F8]'
                  }`}
                >
                  {isRTL ? 'حل شدہ' : 'Resolved'} (<span className="ltr-isolate">{resolvedCount}</span>)
                </button>
              </div>
            </div>
          </div>

          {/* Safety Issues Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5">
            {filteredIssues.map((issue) => (
              <div
                key={issue.id}
                onClick={() => setSelectedIssueDetail(issue)}
                className={`bg-white rounded-[8px] p-4 border shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col justify-between space-y-3 hover:border-[#00512C] transition duration-150 cursor-pointer ${
                  issue.severity === 'Critical' && issue.status === 'Open'
                    ? 'border-[#BA1A1A]/35 ring-1 ring-[#BA1A1A]'
                    : 'border-[#BFC9BE]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111C2D] bg-[#F0F3FF] px-2 py-0.5 rounded border border-[#BFC9BE] ltr-isolate">
                      {issue.id}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                          issue.severity === 'Critical'
                            ? 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35'
                            : issue.severity === 'High'
                            ? 'bg-[#FFDCBD] text-[#895000] border-[#FCD34D]'
                            : 'bg-[#F0F3FF] text-[#3F4941] border-[#BFC9BE]'
                        }`}
                      >
                        {issue.severity}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          issue.status === 'Resolved'
                            ? 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]'
                            : 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35'
                        }`}
                      >
                        {issue.status}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-[#111C2D] leading-snug">{issue.issueType}</h3>
                    <div className="text-xs font-semibold text-[#3F4941] mt-0.5 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#BA1A1A] shrink-0" />
                      <span className="truncate" title={`${issue.houseId} — ${issue.houseAddress}`}>
                        {issue.houseId} — {issue.houseAddress}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#3F4941] line-clamp-2 leading-relaxed">{issue.description || 'No description provided.'}</p>

                  {issue.photoUrl && (
                    <div
                      className="rounded-md overflow-hidden h-36 border border-[#BFC9BE] relative group cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIssueDetail(issue);
                      }}
                    >
                      <img src={issue.photoUrl} alt="Safety Evidence" className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                      <div className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white font-semibold text-xs gap-1.5 backdrop-blur-2xs">
                        <Eye className="h-4 w-4" /> <span>View Evidence Photo</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E8EEFF] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#6F7A70] font-medium">Assigned Officer:</span>
                    <span className="font-semibold text-[#111C2D] truncate max-w-[170px]">{issue.assignedEngineer}</span>
                  </div>

                  <div className="flex items-center gap-1.5 pt-0.5">
                    {issue.status === 'Open' ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setResolveModalIssue(issue);
                          }}
                          className="flex-1 py-1.5 px-2.5 bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold rounded-md transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isRTL ? 'حل کریں' : 'Mark Resolved'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIssueDetail(issue);
                          }}
                          className="py-1.5 px-2.5 bg-white border border-[#BFC9BE] hover:border-[#00512C] hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold rounded-md transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          title={isRTL ? 'تفصیلات دیکھیں' : 'View Incident Details'}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{isRTL ? 'تفصیل' : 'Details'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAssignEngineerModalIssue(issue);
                            setSelectedEngineerName(issue.assignedEngineer || engineers[0]?.name);
                          }}
                          className="p-1.5 bg-white border border-[#BFC9BE] hover:border-[#00512C] text-[#3F4941] rounded-md transition cursor-pointer shrink-0"
                          title={isRTL ? 'افسر تبدیل کریں' : 'Reassign Engineer'}
                        >
                          <UserCheck className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex-1 py-1.5 px-2.5 bg-[#A1F5BB] text-[#00512C] text-center text-xs font-semibold rounded-md border border-[#95E9B0] flex items-center justify-center gap-1.5 whitespace-nowrap">
                          <ShieldCheck className="h-4 w-4 text-[#0F6B3E] shrink-0" />
                          <span>{isRTL ? 'حل شدہ اور بند' : 'Rectified & Closed'}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIssueDetail(issue);
                          }}
                          className="py-1.5 px-2.5 bg-white border border-[#BFC9BE] hover:border-[#00512C] hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold rounded-md transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          title={isRTL ? 'تفصیلات دیکھیں' : 'View Incident Details'}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{isRTL ? 'تفصیل' : 'Details'}</span>
                        </button>
                      </>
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
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-start justify-between gap-4 px-5 py-3.5 bg-[#00512C] border-b border-[#0F6B3E] text-white shrink-0">
              <BilingualTitle
                en="Log Safety Incident / Defect"
                ur="حفاظتی خرابی / واقعہ درج کریں"
                subtitle="Field HSE Non-Compliance Record"
              />
              <button
                type="button"
                onClick={() => {
                  setIsLogViolationModalOpen(false);
                  setViolationErrors({});
                }}
                className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleLogViolationSubmit} noValidate className="p-5 overflow-y-auto space-y-4">
              {Object.keys(violationErrors).some((k) => k !== 'resolutionNotes' && violationErrors[k]) && (
                <div className="rounded-md bg-[#FFDAD6] border border-[#BA1A1A]/35 px-3 py-2 text-xs font-semibold text-[#BA1A1A]">
                  {isRTL ? 'براہ کرم * نشان زدہ تمام لازمی خانے پُر کریں۔' : 'Please fill all mandatory fields marked with * before logging the incident.'}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <BilingualLabel en="Select House Site" ur="مکان منتخب کریں" required />
                  <select
                    value={violationForm.houseId}
                    onChange={(e) => {
                      setViolationForm({ ...violationForm, houseId: e.target.value });
                      setViolationErrors((prev) => ({ ...prev, houseId: false }));
                    }}
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md font-semibold focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] ${violationErrors.houseId ? 'border-[#BA1A1A]' : 'border-[#BFC9BE]'}`}
                  >
                    <option value="">{isRTL ? 'مکان منتخب کریں...' : 'Select House...'}</option>
                    {houses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id} — {h.ownerName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <BilingualLabel en="Severity Level" ur="شدت کی سطح" required />
                  <select
                    value={violationForm.severity}
                    onChange={(e) => {
                      setViolationForm({ ...violationForm, severity: e.target.value });
                      setViolationErrors((prev) => ({ ...prev, severity: false }));
                    }}
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md font-semibold focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] ${violationErrors.severity ? 'border-[#BA1A1A]' : 'border-[#BFC9BE]'}`}
                  >
                    <option value="Critical">{isRTL ? 'شدید خطرہ — فوری کام روکیں' : 'Critical — Immediate Stop Work'}</option>
                    <option value="High">{isRTL ? 'زیادہ شدت' : 'High Severity'}</option>
                    <option value="Medium">{isRTL ? 'درمیانی شدت' : 'Medium Severity'}</option>
                    <option value="Low">{isRTL ? 'کم / مشاورتی' : 'Low / Advisory'}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <BilingualLabel en="Safety Issue Type" ur="حفاظتی مسئلے کی قسم" required />
                  <select
                    value={violationForm.issueType}
                    onChange={(e) => {
                      setViolationForm({ ...violationForm, issueType: e.target.value });
                      setViolationErrors((prev) => ({ ...prev, issueType: false }));
                    }}
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md font-semibold focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] ${violationErrors.issueType ? 'border-[#BA1A1A]' : 'border-[#BFC9BE]'}`}
                  >
                    <option value="Missing safety helmet / PPE (Advisory)">{isRTL ? 'حفاظتی ہیلمٹ / پی پی ای کی کمی' : 'Missing safety helmet / PPE (Advisory)'}</option>
                    <option value="Spallation / Exposed Rebar">{isRTL ? 'کنکریٹ اکھڑنا / سریہ نظر آنا' : 'Spallation / Exposed Rebar'}</option>
                    <option value="Structural Crack">{isRTL ? 'تعمیراتی دراڑ' : 'Structural Crack'}</option>
                    <option value="Dust / Mask Non-Compliance">{isRTL ? 'دھول / ماسک کا استعمال نہ کرنا' : 'Dust / Mask Non-Compliance'}</option>
                    <option value="No Clean Drinking Water">{isRTL ? 'پینے کے صاف پانی کی عدم دستیابی' : 'No Clean Drinking Water'}</option>
                    <option value="Child Labour Violation">{isRTL ? 'چائلڈ لیبر کی خلاف ورزی' : 'Child Labour Violation'}</option>
                    <option value="Worker Injury Reported">{isRTL ? 'مزدور کے زخمی ہونے کی اطلاع' : 'Worker Injury Reported'}</option>
                    <option value="Debris / Drainage Blockage">{isRTL ? 'ملبہ / نکاسی آب میں رکاوٹ' : 'Debris / Drainage Blockage'}</option>
                  </select>
                </div>

                <div>
                  <BilingualLabel en="Assigned Field Officer" ur="متعلقہ فیلڈ افسر" required />
                  <select
                    value={violationForm.assignedEngineer}
                    onChange={(e) => {
                      setViolationForm({ ...violationForm, assignedEngineer: e.target.value });
                      setViolationErrors((prev) => ({ ...prev, assignedEngineer: false }));
                    }}
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md font-semibold focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] ${violationErrors.assignedEngineer ? 'border-[#BA1A1A]' : 'border-[#BFC9BE]'}`}
                  >
                    <option value="">{isRTL ? 'فیلڈ افسر منتخب کریں...' : 'Select Officer...'}</option>
                    {engineers.map((eng) => (
                      <option key={eng.id} value={eng.name}>{eng.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <BilingualLabel en="Incident Description" ur="واقعے کی تفصیل" required />
                <textarea
                  value={violationForm.description}
                  onChange={(e) => {
                    setViolationForm({ ...violationForm, description: e.target.value });
                    setViolationErrors((prev) => ({ ...prev, description: false }));
                  }}
                  placeholder={isRTL ? 'سائٹ پر دیکھے گئے خطرے کی تفصیل لکھیں...' : 'Describe observed hazard on site...'}
                  rows={2}
                  className={`w-full px-3 py-2 text-xs bg-white border rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] ${violationErrors.description ? 'border-[#BA1A1A]' : 'border-[#BFC9BE]'}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8EEFF]">
                <button
                  type="button"
                  onClick={() => {
                    setIsLogViolationModalOpen(false);
                    setViolationErrors({});
                  }}
                  className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] text-xs font-semibold hover:bg-[#FBF9F8] transition cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold transition cursor-pointer"
                >
                  {isRTL ? 'واقعہ درج کریں' : 'Log Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: RESOLVE INCIDENT */}
      {resolveModalIssue && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-start justify-between gap-4 px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E]">
              <BilingualTitle
                en={`Mark Issue Resolved: ${resolveModalIssue.id}`}
                ur="مسئلہ حل قرار دیں"
              />
              <button
                type="button"
                onClick={() => {
                  setResolveModalIssue(null);
                  setViolationErrors((prev) => ({ ...prev, resolutionNotes: false }));
                }}
                className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} noValidate className="p-5 space-y-4">
              {violationErrors.resolutionNotes && (
                <div className="rounded-md bg-[#FFDAD6] border border-[#BA1A1A]/35 px-3 py-2 text-xs font-semibold text-[#BA1A1A]">
                  {isRTL ? 'براہ کرم اصلاحی اقدام کی تفصیل درج کریں۔' : 'Please enter corrective action notes before confirming resolution.'}
                </div>
              )}

              <div>
                <BilingualLabel en="Corrective Action Notes" ur="اصلاحی اقدام کی تفصیل" required />
                <textarea
                  value={resolutionNotes}
                  onChange={(e) => {
                    setResolutionNotes(e.target.value);
                    setViolationErrors((prev) => ({ ...prev, resolutionNotes: false }));
                  }}
                  placeholder={isRTL ? 'مثلاً حفاظتی ہیلمٹ تقسیم کر دیے گئے' : 'e.g. Safety helmets distributed; drainage cleared.'}
                  rows={3}
                  className={`w-full px-3 py-2 text-xs bg-white border rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] ${violationErrors.resolutionNotes ? 'border-[#BA1A1A]' : 'border-[#BFC9BE]'}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8EEFF]">
                <button
                  type="button"
                  onClick={() => {
                    setResolveModalIssue(null);
                    setViolationErrors((prev) => ({ ...prev, resolutionNotes: false }));
                  }}
                  className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] text-xs font-semibold hover:bg-[#FBF9F8] transition cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold transition cursor-pointer"
                >
                  {isRTL ? 'حل کی تصدیق کریں' : 'Confirm Resolution'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REASSIGN ENGINEER */}
      {assignEngineerModalIssue && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E]">
              <h3 className="text-sm font-bold text-white">
                {isRTL
                  ? 'افسر تبدیل کریں (Reassign Rectification Officer)'
                  : 'Reassign Rectification Officer (افسر تبدیل کریں)'}
              </h3>
              <button
                onClick={() => setAssignEngineerModalIssue(null)}
                className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAssignEngineerSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-[#111C2D] uppercase tracking-wider mb-1">
                  {isRTL ? 'فیلڈ انجینئر منتخب کریں' : 'Select Field Engineer'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#3F4941]">
                    ({isRTL ? 'Select Field Engineer' : 'فیلڈ انجینئر منتخب کریں'})
                  </span>{' '}
                  <span className="text-[#BA1A1A]">*</span>
                </label>
                <select
                  value={selectedEngineerName}
                  onChange={(e) => setSelectedEngineerName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#BFC9BE] rounded-md font-semibold focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D]"
                >
                  {engineers.map((eng) => (
                    <option key={eng.id} value={eng.name}>{eng.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8EEFF]">
                <button
                  type="button"
                  onClick={() => setAssignEngineerModalIssue(null)}
                  className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] text-xs font-semibold hover:bg-[#FBF9F8] transition cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں (Cancel)' : 'Cancel (منسوخ کریں)'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold transition cursor-pointer"
                >
                  {isRTL ? 'افسر تفویض کریں (Assign Officer)' : 'Assign Officer (افسر تفویض کریں)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: FULL INCIDENT DETAILS & EVIDENCE VIEWER */}
      {selectedIssueDetail && (
        <div
          className="fixed inset-0 z-[100] !mt-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedIssueDetail(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#BFC9BE] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E] shrink-0">
              <div className="flex-1 pr-3 min-w-0">
                <div className="flex items-center flex-wrap gap-2 mb-1">
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[#0F6B3E] text-white border border-white/20 ltr-isolate">
                    {selectedIssueDetail.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                      selectedIssueDetail.severity === 'Critical'
                        ? 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35'
                        : selectedIssueDetail.severity === 'High'
                        ? 'bg-[#FFDCBD] text-[#895000] border-[#FCD34D]'
                        : 'bg-[#F0F3FF] text-[#3F4941] border-[#BFC9BE]'
                    }`}
                  >
                    {selectedIssueDetail.severity}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      selectedIssueDetail.status === 'Resolved'
                        ? 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]'
                        : 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35'
                    }`}
                  >
                    {selectedIssueDetail.status}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white leading-snug">{selectedIssueDetail.issueType}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIssueDetail(null)}
                className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F0F3FF] border border-[#E8EEFF] rounded-lg p-3.5 text-xs">
                <div>
                  <span className="block text-[10px] font-semibold text-[#6F7A70] uppercase tracking-wider">
                    {isRTL ? 'مکان نمبر' : 'House / Project ID'}
                  </span>
                  <span className="font-mono font-bold text-[#00512C] mt-0.5 block ltr-isolate">
                    {selectedIssueDetail.houseId || '—'}
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] font-semibold text-[#6F7A70] uppercase tracking-wider">
                    {isRTL ? 'ذمہ دار انجینئر' : 'Assigned Officer'}
                  </span>
                  <span className="font-semibold text-[#111C2D] mt-0.5 block">
                    {selectedIssueDetail.assignedEngineer || 'Unassigned'}
                  </span>
                </div>

                <div className="sm:col-span-2">
                  <span className="block text-[10px] font-semibold text-[#6F7A70] uppercase tracking-wider">
                    {isRTL ? 'مقام / پتہ' : 'Site Location & Address'}
                  </span>
                  <span className="font-semibold text-[#111C2D] mt-0.5 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#BA1A1A] shrink-0 mt-0.5" />
                    <span>{selectedIssueDetail.houseAddress || '—'}</span>
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] font-semibold text-[#6F7A70] uppercase tracking-wider">
                    {isRTL ? 'رپورٹ کی تاریخ' : 'Reported Date'}
                  </span>
                  <span className="font-medium text-[#111C2D] mt-0.5 block ltr-isolate">
                    {formatIncidentDate(selectedIssueDetail.reportedDate || selectedIssueDetail.createdAt)}
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] font-semibold text-[#6F7A70] uppercase tracking-wider">
                    {isRTL ? 'حل کی تاریخ' : 'Resolved At'}
                  </span>
                  <span className="font-medium text-[#111C2D] mt-0.5 block ltr-isolate">
                    {selectedIssueDetail.resolvedAt
                      ? formatIncidentDate(selectedIssueDetail.resolvedAt)
                      : isRTL ? 'زیر التواء' : 'Pending Rectification'}
                  </span>
                </div>
              </div>

              {/* Description */}
              <div>
                <span className="block text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider mb-1.5">
                  {isRTL ? 'واقعہ / خطرے کی مکمل تفصیل' : 'Incident / Hazard Description'}
                </span>
                <div className="bg-white border border-[#BFC9BE] rounded-lg p-3 text-xs text-[#111C2D] whitespace-pre-wrap leading-relaxed">
                  {selectedIssueDetail.description || (isRTL ? 'کوئی تفصیل درج نہیں کی گئی۔' : 'No description provided.')}
                </div>
              </div>

              {/* Resolution Notes if Resolved or present */}
              {(selectedIssueDetail.status === 'Resolved' || selectedIssueDetail.resolutionNotes) && (
                <div>
                  <span className="block text-[10.5px] font-semibold text-[#00512C] uppercase tracking-wider mb-1.5">
                    {isRTL ? 'اصلاحی کارروائی کے نوٹس' : 'Corrective Action / Resolution Notes'}
                  </span>
                  <div className="bg-[#F0F3FF] border border-[#95E9B0] rounded-lg p-3 text-xs text-[#00512C] whitespace-pre-wrap leading-relaxed">
                    {selectedIssueDetail.resolutionNotes || (isRTL ? 'حل شدہ قرار دیا گیا۔' : 'Marked resolved without additional remarks.')}
                  </div>
                </div>
              )}

              {/* Evidence Photo */}
              <div>
                <span className="block text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider mb-1.5">
                  {isRTL ? 'تصویری ثبوت' : 'Photographic Evidence'}
                </span>
                {selectedIssueDetail.photoUrl ? (
                  <div className="rounded-md overflow-hidden max-h-[320px] border border-[#BFC9BE] bg-[#F0F3FF]">
                    <img
                      src={selectedIssueDetail.photoUrl}
                      alt="Full Evidence"
                      className="w-full h-full max-h-[320px] object-contain mx-auto"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[#BFC9BE] bg-[#F0F3FF] px-4 py-3.5 flex items-center gap-2 text-xs text-[#6F7A70]">
                    <Camera className="h-4 w-4 text-[#6F7A70] shrink-0" />
                    <span>{isRTL ? 'اس واقعے کے ساتھ کوئی تصویر منسلک نہیں ہے۔' : 'No photographic evidence attached to this incident.'}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[#F0F3FF] border-t border-[#E8EEFF] shrink-0">
              <div className="flex items-center gap-2">
                {selectedIssueDetail.status === 'Open' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const issue = selectedIssueDetail;
                        setSelectedIssueDetail(null);
                        setResolveModalIssue(issue);
                      }}
                      className="px-3 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isRTL ? 'حل کریں' : 'Mark Resolved'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const issue = selectedIssueDetail;
                        setSelectedIssueDetail(null);
                        setAssignEngineerModalIssue(issue);
                        setSelectedEngineerName(issue.assignedEngineer || engineers[0]?.name || '');
                      }}
                      className="px-3 py-1.5 rounded-md bg-white border border-[#BFC9BE] hover:border-[#00512C] text-[#3F4941] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>{isRTL ? 'افسر تفویض کریں' : 'Reassign Officer'}</span>
                    </button>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedIssueDetail(null)}
                className="px-4 py-1.5 rounded-md border border-[#BFC9BE] bg-white text-[#3F4941] text-xs font-semibold hover:bg-[#FBF9F8] transition cursor-pointer"
              >
                {isRTL ? 'بند کریں' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
