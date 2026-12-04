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
  iconBoxClass,
  badgeClass,
  isRTL,
  children,
}) => (
  <div
    className={`rounded-[8px] overflow-hidden border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150 ${
      isOpen
        ? 'border-[#064E3B] shadow-sm'
        : 'border-[#CBD5E1] hover:border-[#064E3B]'
    }`}
  >
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-expanded={isOpen}
      className={`w-full px-3.5 py-2 min-h-[48px] flex items-center justify-between gap-2.5 bg-white hover:bg-[#ECFDF5]/40 transition-colors duration-150 cursor-pointer ${
        isRTL ? 'text-right' : 'text-left'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 text-white ${iconBoxClass}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-semibold tracking-tight text-[#0F172A] leading-snug">
            {title}
          </div>
          {subtitle && (
            <div className="text-[11.5px] text-[#64748B] font-normal leading-snug">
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
          className={`h-4 w-4 text-[#64748B] transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#064E3B]' : ''
          }`}
        />
      </div>
    </button>

    {isOpen && (
      <div className="p-4 bg-[#F8FAFC] border-t border-[#E2E8F0]">{children}</div>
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
      <div className="bg-[#064E3B] rounded-[8px] px-5 py-3.5 border border-[#047857] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#047857] text-[#ECFDF5] border border-white/20 uppercase tracking-wider">
              {isRTL ? 'زیرو ٹالرینس پروٹوکول' : 'Zero Tolerance Protocol'}
            </span>
          </div>
          <h1 className="text-lg font-bold text-white tracking-tight mt-1">
            {isRTL ? 'سیفٹی اور ماحولیاتی تحفظ (HSE)' : 'Safety & HSE Management'}
          </h1>
          <p className="text-xs text-emerald-100/90 mt-0.5">
            {isRTL
              ? 'سائٹ پر حفاظتی خطرات، حفاظتی سامان کی جانچ اور فوری اصلاحی احکامات'
              : 'Monitor HSE hazards, site PPE compliance, structural checks, and dispatch immediate rectification orders'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAllSections}
            className="px-3 py-1.5 rounded-md bg-[#047857] hover:bg-[#047857]/80 text-white border border-white/20 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ChevronsUpDown className="h-3.5 w-3.5 text-emerald-100" />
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
            className="px-3 py-1.5 rounded-md bg-white hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#064E3B]" />
            <span>{isRTL ? 'سیفٹی رپورٹ پی ڈی ایف' : 'Export Safety Dossier'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLogViolationModalOpen(true)}
            className="px-3.5 py-1.5 rounded-md bg-[#B91C1C] hover:bg-red-800 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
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
        iconBoxClass="bg-[#B91C1C]"
        badgeClass="bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]"
        title={isRTL ? 'حفاظتی اعداد و شمار' : 'HSE Safety Overview'}
        subtitle={isRTL ? 'فعال خطرات، بندش کے احکامات اور تعمیل' : 'Open incidents, stop-work & compliance index'}
        badge={`${totalOpen} ${isRTL ? 'فعال' : 'Active'}`}
        isRTL={isRTL}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
          <div className="bg-white rounded-[8px] p-3.5 border border-[#CBD5E1] hover:border-[#B45309] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{totalOpen}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider block">
                {isRTL ? 'زیر کارروائی مسائل' : 'Open Incidents'}
              </span>
              <span className="text-sm font-bold text-[#0F172A] block mt-0.5">
                {isRTL ? 'فعال مسائل' : 'Active Cases'}
              </span>
              <span className="text-[11px] text-[#B45309] font-medium block mt-0.5">
                {isRTL ? 'فوری کارروائی درکار' : 'Field Action Required'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#CBD5E1] hover:border-[#B91C1C] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{criticalCount}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider block">
                {isRTL ? 'کام روکنے کے احکامات' : 'Stop-Work Orders'}
              </span>
              <span className="text-sm font-bold text-[#0F172A] block mt-0.5">
                {isRTL ? 'شدید خطرہ' : 'Critical Priority'}
              </span>
              <span className="text-[11px] text-[#B91C1C] font-medium block mt-0.5">
                {isRTL ? 'فوری خطرہ ختم کریں' : 'Immediate Hazard Clearance'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#CBD5E1] hover:border-[#15803D] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#DCFCE7] text-[#166534] border border-[#A7F3D0] flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{resolvedCount}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider block">
                {isRTL ? 'حل شدہ مسائل' : 'Rectified & Closed'}
              </span>
              <span className="text-sm font-bold text-[#0F172A] block mt-0.5">
                {isRTL ? 'تصدیق شدہ مسائل' : 'Resolved Issues'}
              </span>
              <span className="text-[11px] text-[#15803D] font-medium block mt-0.5">
                {isRTL ? 'انجینئرز سے تصدیق شدہ' : 'Audit Verified by Engineers'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#CBD5E1] hover:border-[#064E3B] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[4rem] px-2.5 rounded-md bg-[#ECFDF5] text-[#064E3B] border border-[#A7F3D0] flex items-center justify-center shrink-0">
              <span className="text-base font-bold leading-none ltr-isolate">
                {totalReports > 0 ? `${complianceRate}%` : '0%'}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider block">
                {isRTL ? 'سیفٹی انڈیکس' : 'HSE Resolution Rate'}
              </span>
              <span className="text-sm font-bold text-[#0F172A] block mt-0.5">
                {totalReports > 0 ? (isRTL ? 'حل شدہ شرح' : 'Verified Closure') : (isRTL ? 'کوئی ڈیٹا نہیں' : 'No Incidents Yet')}
              </span>
              <span className="text-[11px] text-[#047857] font-medium block mt-0.5">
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
        iconBoxClass="bg-[#B45309]"
        badgeClass="bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1]"
        title={isRTL ? 'حفاظتی واقعات اور نقائص' : 'Safety Incidents & Defects Register'}
        subtitle={isRTL ? 'تلاش، فلٹر اور اصلاحی کارروائیاں' : 'Filter incidents, view evidence & dispatch actions'}
        badge={`${filteredIssues.length} ${isRTL ? 'ریکارڈ' : 'Items'}`}
        isRTL={isRTL}
      >
        <div className="space-y-4">
          {/* Filter Toolbar */}
          <div className="bg-white p-3 rounded-[8px] border border-[#CBD5E1] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className={`h-4 w-4 text-[#64748B] absolute ${isRTL ? 'right-3' : 'left-3'} top-2 pointer-events-none`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isRTL ? 'خطرے کی نوعیت، مکان نمبر یا انجینئر سے تلاش کریں...' : 'Search hazard type, house ID, engineer...'}
                className={`w-full ${isRTL ? 'pr-9 pl-4' : 'pl-9 pr-4'} py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] transition`}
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
                        ? 'bg-[#064E3B] text-white'
                        : 'bg-[#F8FAFC] border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="h-5 w-[1px] bg-[#CBD5E1] mx-1 hidden sm:block" />

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveStatus('ALL')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                    activeStatus === 'ALL' ? 'bg-[#064E3B] text-white' : 'text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {isRTL ? 'تمام' : 'All'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStatus('OPEN')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                    activeStatus === 'OPEN' ? 'bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]' : 'text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {isRTL ? 'زیر التواء' : 'Open'} (<span className="ltr-isolate">{totalOpen}</span>)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStatus('RESOLVED')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                    activeStatus === 'RESOLVED' ? 'bg-[#DCFCE7] text-[#166534] border border-[#A7F3D0]' : 'text-[#475569] hover:bg-[#F1F5F9]'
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
                className={`bg-white rounded-[8px] p-4 border shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between space-y-3 hover:border-[#064E3B] transition duration-150 cursor-pointer ${
                  issue.severity === 'Critical' && issue.status === 'Open'
                    ? 'border-[#FCA5A5] ring-1 ring-[#FCA5A5]'
                    : 'border-[#CBD5E1]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A] bg-[#F8FAFC] px-2 py-0.5 rounded border border-[#CBD5E1] ltr-isolate">
                      {issue.id}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                          issue.severity === 'Critical'
                            ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                            : issue.severity === 'High'
                            ? 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
                            : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                        }`}
                      >
                        {issue.severity}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          issue.status === 'Resolved'
                            ? 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]'
                            : 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                        }`}
                      >
                        {issue.status}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A] leading-snug">{issue.issueType}</h3>
                    <div className="text-xs font-semibold text-[#475569] mt-0.5 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#B91C1C] shrink-0" />
                      <span className="truncate" title={`${issue.houseId} — ${issue.houseAddress}`}>
                        {issue.houseId} — {issue.houseAddress}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">{issue.description || 'No description provided.'}</p>

                  {issue.photoUrl && (
                    <div
                      className="rounded-md overflow-hidden h-36 border border-[#CBD5E1] relative group cursor-pointer"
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

                <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#64748B] font-medium">Assigned Officer:</span>
                    <span className="font-semibold text-[#0F172A] truncate max-w-[170px]">{issue.assignedEngineer}</span>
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
                          className="flex-1 py-1.5 px-2.5 bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold rounded-md transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                          className="py-1.5 px-2.5 bg-white border border-[#CBD5E1] hover:border-[#064E3B] hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold rounded-md transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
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
                          className="p-1.5 bg-white border border-[#CBD5E1] hover:border-[#064E3B] text-[#334155] rounded-md transition cursor-pointer shrink-0"
                          title={isRTL ? 'افسر تبدیل کریں' : 'Reassign Engineer'}
                        >
                          <UserCheck className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex-1 py-1.5 px-2.5 bg-[#DCFCE7] text-[#166534] text-center text-xs font-semibold rounded-md border border-[#A7F3D0] flex items-center justify-center gap-1.5 whitespace-nowrap">
                          <ShieldCheck className="h-4 w-4 text-[#15803D] shrink-0" />
                          <span>{isRTL ? 'حل شدہ اور بند' : 'Rectified & Closed'}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIssueDetail(issue);
                          }}
                          className="py-1.5 px-2.5 bg-white border border-[#CBD5E1] hover:border-[#064E3B] hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold rounded-md transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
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
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#CBD5E1] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#064E3B] border-b border-[#047857] text-white shrink-0">
              <div className="flex-1 pr-3">
                <h3 className="text-sm font-bold text-white">
                  {isRTL
                    ? 'حفاظتی خرابی / واقعہ درج کریں (Log Safety Incident / Defect)'
                    : 'Log Safety Incident / Defect (حفاظتی خرابی / واقعہ درج کریں)'}
                </h3>
                <p className="text-[11px] text-emerald-100">
                  {isRTL
                    ? 'سائٹ حفاظتی خلاف ورزی کا ریکارڈ — Field HSE Non-Compliance Record'
                    : 'Field HSE Non-Compliance Record (سائٹ حفاظتی خلاف ورزی کا ریکارڈ)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsLogViolationModalOpen(false);
                  setViolationErrors({});
                }}
                className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleLogViolationSubmit} noValidate className="p-5 overflow-y-auto space-y-3.5">
              {Object.keys(violationErrors).some((k) => k !== 'resolutionNotes' && violationErrors[k]) && (
                <div className="rounded-md bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-xs font-semibold text-[#991B1B]">
                  Please fill all mandatory fields marked with * before logging the incident. (براہ کرم * نشان زدہ تمام لازمی خانے پُر کریں۔)
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider mb-1">
                    {isRTL ? 'گھر منتخب کریں' : 'Select House Site'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Select House Site' : 'مکان منتخب کریں'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    value={violationForm.houseId}
                    onChange={(e) => {
                      setViolationForm({ ...violationForm, houseId: e.target.value });
                      setViolationErrors((prev) => ({ ...prev, houseId: false }));
                    }}
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] ${violationErrors.houseId ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                  >
                    <option value="">Select House... (مکان منتخب کریں...)</option>
                    {houses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id} — {h.ownerName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider mb-1">
                    {isRTL ? 'شدت کی سطح' : 'Severity Level'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Severity Level' : 'شدت کی سطح'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    value={violationForm.severity}
                    onChange={(e) => {
                      setViolationForm({ ...violationForm, severity: e.target.value });
                      setViolationErrors((prev) => ({ ...prev, severity: false }));
                    }}
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] ${violationErrors.severity ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                  >
                    <option value="Critical">Critical — Immediate Stop Work (شدید خطرہ — فوری کام روکیں)</option>
                    <option value="High">High Severity (زیادہ شدت)</option>
                    <option value="Medium">Medium Severity (درمیانی شدت)</option>
                    <option value="Low">Low / Advisory (کم / مشاورتی)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider mb-1">
                    {isRTL ? 'حفاظتی مسئلے کی قسم' : 'Safety Issue Type'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Safety Issue Type' : 'حفاظتی مسئلے کی قسم'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    value={violationForm.issueType}
                    onChange={(e) => {
                      setViolationForm({ ...violationForm, issueType: e.target.value });
                      setViolationErrors((prev) => ({ ...prev, issueType: false }));
                    }}
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] ${violationErrors.issueType ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                  >
                    <option value="Missing safety helmet / PPE (Advisory)">Missing safety helmet / PPE (حفاظتی ہیلمٹ / پی پی ای کی کمی)</option>
                    <option value="Spallation / Exposed Rebar">Spallation / Exposed Rebar (کنکریٹ اکھڑنا / سریہ نظر آنا)</option>
                    <option value="Structural Crack">Structural Crack (تعمیراتی دراڑ)</option>
                    <option value="Dust / Mask Non-Compliance">Dust / Mask Non-Compliance (دھول / ماسک کا استعمال نہ کرنا)</option>
                    <option value="No Clean Drinking Water">No Clean Drinking Water (پینے کے صاف پانی کی عدم دستیابی)</option>
                    <option value="Child Labour Violation">Child Labour Violation (چائلڈ لیبر کی خلاف ورزی)</option>
                    <option value="Worker Injury Reported">Worker Injury Reported (مزدور کے زخمی ہونے کی اطلاع)</option>
                    <option value="Debris / Drainage Blockage">Debris / Drainage Blockage (ملبہ / نکاسی آب میں رکاوٹ)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider mb-1">
                    {isRTL ? 'متعلقہ فیلڈ افسر' : 'Assigned Field Officer'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Assigned Field Officer' : 'متعلقہ فیلڈ افسر'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    value={violationForm.assignedEngineer}
                    onChange={(e) => {
                      setViolationForm({ ...violationForm, assignedEngineer: e.target.value });
                      setViolationErrors((prev) => ({ ...prev, assignedEngineer: false }));
                    }}
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] ${violationErrors.assignedEngineer ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                  >
                    <option value="">Select Officer... (فیلڈ افسر منتخب کریں...)</option>
                    {engineers.map((eng) => (
                      <option key={eng.id} value={eng.name}>{eng.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider mb-1">
                  {isRTL ? 'واقعے کی تفصیل' : 'Incident Description'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#475569]">
                    ({isRTL ? 'Incident Description' : 'واقعے کی تفصیل'})
                  </span>{' '}
                  <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  value={violationForm.description}
                  onChange={(e) => {
                    setViolationForm({ ...violationForm, description: e.target.value });
                    setViolationErrors((prev) => ({ ...prev, description: false }));
                  }}
                  placeholder="Describe observed hazard on site... (سائٹ پر دیکھے گئے خطرے کی تفصیل لکھیں...)"
                  rows={2}
                  className={`w-full px-3 py-2 text-xs bg-white border rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] ${violationErrors.description ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setIsLogViolationModalOpen(false);
                    setViolationErrors({});
                  }}
                  className="px-4 py-1.5 rounded-md border border-[#CBD5E1] text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] transition cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں (Cancel)' : 'Cancel (منسوخ کریں)'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer"
                >
                  {isRTL ? 'واقعہ درج کریں (Log Incident)' : 'Log Incident (واقعہ درج کریں)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: RESOLVE INCIDENT */}
      {resolveModalIssue && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#CBD5E1] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857]">
              <h3 className="text-sm font-bold text-white">
                {isRTL
                  ? `مسئلہ حل قرار دیں (Mark Issue Resolved): ${resolveModalIssue.id}`
                  : `Mark Issue Resolved (مسئلہ حل قرار دیں): ${resolveModalIssue.id}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setResolveModalIssue(null);
                  setViolationErrors((prev) => ({ ...prev, resolutionNotes: false }));
                }}
                className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} noValidate className="p-5 space-y-3.5">
              {violationErrors.resolutionNotes && (
                <div className="rounded-md bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-xs font-semibold text-[#991B1B]">
                  Please enter corrective action notes before confirming resolution. (براہ کرم اصلاحی اقدام کی تفصیل درج کریں۔)
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider mb-1">
                  {isRTL ? 'اصلاحی اقدام کی تفصیل' : 'Corrective Action Notes'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#475569]">
                    ({isRTL ? 'Corrective Action Notes' : 'اصلاحی اقدام کی تفصیل'})
                  </span>{' '}
                  <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  value={resolutionNotes}
                  onChange={(e) => {
                    setResolutionNotes(e.target.value);
                    setViolationErrors((prev) => ({ ...prev, resolutionNotes: false }));
                  }}
                  placeholder="e.g. Safety helmets distributed; drainage cleared. (مثلاً حفاظتی ہیلمٹ تقسیم کر دیے گئے)"
                  rows={3}
                  className={`w-full px-3 py-2 text-xs bg-white border rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] ${violationErrors.resolutionNotes ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setResolveModalIssue(null);
                    setViolationErrors((prev) => ({ ...prev, resolutionNotes: false }));
                  }}
                  className="px-4 py-1.5 rounded-md border border-[#CBD5E1] text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] transition cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں (Cancel)' : 'Cancel (منسوخ کریں)'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer"
                >
                  {isRTL ? 'حل کی تصدیق کریں (Confirm Resolution)' : 'Confirm Resolution (حل کی تصدیق کریں)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REASSIGN ENGINEER */}
      {assignEngineerModalIssue && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#CBD5E1] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857]">
              <h3 className="text-sm font-bold text-white">
                {isRTL
                  ? 'افسر تبدیل کریں (Reassign Rectification Officer)'
                  : 'Reassign Rectification Officer (افسر تبدیل کریں)'}
              </h3>
              <button
                onClick={() => setAssignEngineerModalIssue(null)}
                className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAssignEngineerSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider mb-1">
                  {isRTL ? 'فیلڈ انجینئر منتخب کریں' : 'Select Field Engineer'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#475569]">
                    ({isRTL ? 'Select Field Engineer' : 'فیلڈ انجینئر منتخب کریں'})
                  </span>{' '}
                  <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  value={selectedEngineerName}
                  onChange={(e) => setSelectedEngineerName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A]"
                >
                  {engineers.map((eng) => (
                    <option key={eng.id} value={eng.name}>{eng.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setAssignEngineerModalIssue(null)}
                  className="px-4 py-1.5 rounded-md border border-[#CBD5E1] text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] transition cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں (Cancel)' : 'Cancel (منسوخ کریں)'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer"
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
            className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#CBD5E1] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857] shrink-0">
              <div className="flex-1 pr-3 min-w-0">
                <div className="flex items-center flex-wrap gap-2 mb-1">
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[#047857] text-white border border-white/20 ltr-isolate">
                    {selectedIssueDetail.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                      selectedIssueDetail.severity === 'Critical'
                        ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                        : selectedIssueDetail.severity === 'High'
                        ? 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
                        : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1]'
                    }`}
                  >
                    {selectedIssueDetail.severity}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      selectedIssueDetail.status === 'Resolved'
                        ? 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]'
                        : 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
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
                className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3.5 text-xs">
                <div>
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase tracking-wider">
                    {isRTL ? 'مکان نمبر' : 'House / Project ID'}
                  </span>
                  <span className="font-mono font-bold text-[#064E3B] mt-0.5 block ltr-isolate">
                    {selectedIssueDetail.houseId || '—'}
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase tracking-wider">
                    {isRTL ? 'ذمہ دار انجینئر' : 'Assigned Officer'}
                  </span>
                  <span className="font-semibold text-[#0F172A] mt-0.5 block">
                    {selectedIssueDetail.assignedEngineer || 'Unassigned'}
                  </span>
                </div>

                <div className="sm:col-span-2">
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase tracking-wider">
                    {isRTL ? 'مقام / پتہ' : 'Site Location & Address'}
                  </span>
                  <span className="font-semibold text-[#0F172A] mt-0.5 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#B91C1C] shrink-0 mt-0.5" />
                    <span>{selectedIssueDetail.houseAddress || '—'}</span>
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase tracking-wider">
                    {isRTL ? 'رپورٹ کی تاریخ' : 'Reported Date'}
                  </span>
                  <span className="font-medium text-[#0F172A] mt-0.5 block ltr-isolate">
                    {formatIncidentDate(selectedIssueDetail.reportedDate || selectedIssueDetail.createdAt)}
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase tracking-wider">
                    {isRTL ? 'حل کی تاریخ' : 'Resolved At'}
                  </span>
                  <span className="font-medium text-[#0F172A] mt-0.5 block ltr-isolate">
                    {selectedIssueDetail.resolvedAt
                      ? formatIncidentDate(selectedIssueDetail.resolvedAt)
                      : isRTL ? 'زیر التواء' : 'Pending Rectification'}
                  </span>
                </div>
              </div>

              {/* Description */}
              <div>
                <span className="block text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider mb-1.5">
                  {isRTL ? 'واقعہ / خطرے کی مکمل تفصیل' : 'Incident / Hazard Description'}
                </span>
                <div className="bg-white border border-[#CBD5E1] rounded-lg p-3 text-xs text-[#0F172A] whitespace-pre-wrap leading-relaxed">
                  {selectedIssueDetail.description || (isRTL ? 'کوئی تفصیل درج نہیں کی گئی۔' : 'No description provided.')}
                </div>
              </div>

              {/* Resolution Notes if Resolved or present */}
              {(selectedIssueDetail.status === 'Resolved' || selectedIssueDetail.resolutionNotes) && (
                <div>
                  <span className="block text-[10.5px] font-semibold text-[#166534] uppercase tracking-wider mb-1.5">
                    {isRTL ? 'اصلاحی کارروائی کے نوٹس' : 'Corrective Action / Resolution Notes'}
                  </span>
                  <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg p-3 text-xs text-[#064E3B] whitespace-pre-wrap leading-relaxed">
                    {selectedIssueDetail.resolutionNotes || (isRTL ? 'حل شدہ قرار دیا گیا۔' : 'Marked resolved without additional remarks.')}
                  </div>
                </div>
              )}

              {/* Evidence Photo */}
              <div>
                <span className="block text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider mb-1.5">
                  {isRTL ? 'تصویری ثبوت' : 'Photographic Evidence'}
                </span>
                {selectedIssueDetail.photoUrl ? (
                  <div className="rounded-md overflow-hidden max-h-[320px] border border-[#CBD5E1] bg-[#F8FAFC]">
                    <img
                      src={selectedIssueDetail.photoUrl}
                      alt="Full Evidence"
                      className="w-full h-full max-h-[320px] object-contain mx-auto"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3.5 flex items-center gap-2 text-xs text-[#64748B]">
                    <Camera className="h-4 w-4 text-[#94A3B8] shrink-0" />
                    <span>{isRTL ? 'اس واقعے کے ساتھ کوئی تصویر منسلک نہیں ہے۔' : 'No photographic evidence attached to this incident.'}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] shrink-0">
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
                      className="px-3 py-1.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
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
                      className="px-3 py-1.5 rounded-md bg-white border border-[#CBD5E1] hover:border-[#064E3B] text-[#334155] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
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
                className="px-4 py-1.5 rounded-md border border-[#CBD5E1] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] transition cursor-pointer"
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
