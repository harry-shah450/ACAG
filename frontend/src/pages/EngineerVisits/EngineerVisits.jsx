import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
import { generateDomainPdf, generateEngineerVisitCertificatePdf } from '../../utils/pdfGenerator';
import {
  ClipboardCheck,
  Clock,
  Plus,
  Search,
  Check,
  X,
  HardHat,
  ShieldAlert,
  CloudSun,
  RotateCcw,
  Sparkles,
  Download
} from 'lucide-react';

export const EngineerVisits = () => {
  const { isRTL } = useLanguage();
  const [searchParams] = useSearchParams();
  const highlightVisitId = searchParams.get('visitId');
  const initialFilter = searchParams.get('filter') || 'ALL';

  const {
    visits,
    houses,
    engineers,
    scheduleVisit,
    approveVisitReport,
    requestReInspection,
  } = useDashboardData();

  const [activeFilter, setActiveFilter] = useState(initialFilter);
  const [searchQuery, setSearchQuery] = useState(highlightVisitId || '');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeFilter, searchQuery]);

  useEffect(() => {
    const filterParam = searchParams.get('filter');
    if (filterParam) {
      setActiveFilter(filterParam);
    }
  }, [searchParams]);

  const [selectedVisitReport, setSelectedVisitReport] = useState(
    highlightVisitId ? visits.find((v) => String(v.id) === String(highlightVisitId)) || null : null
  );

  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    houseId: '',
    engineerId: '',
    visitDate: new Date().toISOString().split('T')[0],
    visitTime: '10:00 AM',
    visitType: 'Construction Inspection',
    purpose: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [scheduleErrors, setScheduleErrors] = useState({});

  const [reInspectionModalVisit, setReInspectionModalVisit] = useState(null);
  const [reInspectionReason, setReInspectionReason] = useState('');

  useEffect(() => {
    if (isScheduleModalOpen) {
      setScheduleErrors({});
      setScheduleForm((prev) => ({
        ...prev,
        houseId: prev.houseId || houses[0]?.id || '',
        engineerId: prev.engineerId || engineers[0]?.id || '',
      }));
    }
  }, [isScheduleModalOpen, houses, engineers]);

  const filteredVisits = visits.filter((v) => {
    if (activeFilter === 'SCHEDULED' && v.status !== 'Scheduled') return false;
    if (activeFilter === 'COMPLETED' && v.status !== 'Completed') return false;
    if (activeFilter === 'PENDING_APPROVAL' && (v.status !== 'Completed' || v.adminApproved)) return false;
    if (activeFilter === 'RE_INSPECTION' && !v.reInspectionRequired) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        String(v.visitCode || v.id || '').toLowerCase().includes(q) ||
        String(v.houseId || '').toLowerCase().includes(q) ||
        String(v.engineerName || '').toLowerCase().includes(q) ||
        String(v.visitType || '').toLowerCase().includes(q) ||
        String(v.district || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const {
    paginatedItems: paginatedVisits,
    currentPage: safeCurrentPage,
  } = paginateItems(filteredVisits, currentPage, DEFAULT_PAGE_SIZE);

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!scheduleForm.houseId) errors.houseId = 'Select House (*) is required. (مکان منتخب کرنا ضروری ہے)';
    if (!scheduleForm.engineerId) errors.engineerId = 'Select Field Engineer (*) is required. (فیلڈ انجینئر منتخب کرنا ضروری ہے)';
    if (!scheduleForm.visitDate) errors.visitDate = 'Visit Date (*) is required. (دورے کی تاریخ ضروری ہے)';
    if (!scheduleForm.visitTime?.trim()) errors.visitTime = 'Visit Time (*) is required. (دورے کا وقت ضروری ہے)';
    if (!scheduleForm.visitType) errors.visitType = 'Visit Type (*) is required. (معائنے کی قسم ضروری ہے)';

    if (Object.keys(errors).length > 0) {
      setScheduleErrors(errors);
      return;
    }

    const targetHouse = houses.find((h) => h.id === scheduleForm.houseId);
    if (!targetHouse) {
      setScheduleErrors({ houseId: 'Please register or select a valid house first. (براہ کرم پہلے درست مکان منتخب کریں)' });
      return;
    }
    const targetEngineer = engineers.find((eng) => String(eng.id) === String(scheduleForm.engineerId));

    setSubmitting(true);
    try {
      await scheduleVisit({
        houseId: targetHouse.id,
        engineerId: targetEngineer ? targetEngineer.id : null,
        visitType: scheduleForm.visitType,
        visitDate: scheduleForm.visitDate,
        visitTime: scheduleForm.visitTime.trim(),
        purpose: scheduleForm.notes || scheduleForm.purpose || 'Field inspection',
      });
      setIsScheduleModalOpen(false);
      setScheduleErrors({});
    } catch (err) {
      setScheduleErrors({ submit: err?.response?.data?.message || 'Failed to schedule visit' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReInspectionSubmit = async (e) => {
    e.preventDefault();
    if (!reInspectionReason || !reInspectionReason.trim()) {
      setScheduleErrors((prev) => ({ ...prev, reInspectionReason: true }));
      return;
    }
    if (reInspectionModalVisit) {
      await requestReInspection(reInspectionModalVisit.id, reInspectionReason.trim());
      setReInspectionModalVisit(null);
      setReInspectionReason('');
      setScheduleErrors((prev) => ({ ...prev, reInspectionReason: false }));
      if (selectedVisitReport?.id === reInspectionModalVisit.id) {
        setSelectedVisitReport(null);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#064E3B] rounded-[8px] px-5 py-3.5 border border-[#047857] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">
            {isRTL ? 'فیلڈ معائنہ اور انجینئر دورے' : 'Engineer Visits & Field Inspections'}
          </h1>
          <p className="text-xs text-emerald-100/90 mt-0.5">
            {isRTL
              ? 'فیلڈ انجینئرز کے دورے شیڈول کریں، مراحل کی تصدیق اور معائنے کی رپورٹس کا جائزہ لیں'
              : 'Schedule field engineer visits, verify construction milestones, and track site inspection reports'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              generateDomainPdf({
                domain: 'ENGINEERS',
                engineers,
                dateRange: 'All Visits',
                districtFilter: 'All Divisions',
              });
            }}
            className="px-3 py-1.5 rounded-md bg-white hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#064E3B]" />
            <span>{isRTL ? 'پی ڈی ایف ایکسپورٹ' : 'Export Engineers PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsScheduleModalOpen(true)}
            className="px-3.5 py-1.5 rounded-md bg-[#15803D] hover:bg-[#166534] border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isRTL ? 'نیا دورہ شیڈول کریں' : 'Schedule New Visit'}</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#CBD5E1]">
        {[
          { id: 'ALL', label: isRTL ? 'تمام دورے' : 'All Visits', count: visits.length },
          { id: 'SCHEDULED', label: isRTL ? 'شیڈول شدہ دورے' : 'Upcoming Scheduled', count: visits.filter((v) => v.status === 'Scheduled').length },
          { id: 'COMPLETED', label: isRTL ? 'مکمل شدہ دورے' : 'Completed Visits', count: visits.filter((v) => v.status === 'Completed').length },
          { id: 'PENDING_APPROVAL', label: isRTL ? 'زیر جائزہ دورے' : 'Pending Admin Approval', count: visits.filter((v) => v.status === 'Completed' && !v.adminApproved).length },
          { id: 'RE_INSPECTION', label: isRTL ? 'دوبارہ معائنہ مطلوب' : 'Re-Inspection Required', count: visits.filter((v) => v.reInspectionRequired).length },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveFilter(tab.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition flex items-center gap-2 cursor-pointer shrink-0 ${
              activeFilter === tab.id
                ? 'bg-[#064E3B] text-white'
                : 'bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-bold ltr-isolate ${
                activeFilter === tab.id ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-[#334155]'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Search Toolbar */}
      <div className="bg-white p-3.5 rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className={`h-4 w-4 text-[#64748B] absolute ${isRTL ? 'right-3' : 'left-3'} top-2 pointer-events-none`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'دورہ نمبر، مکان، انجینئر یا نوعیت سے تلاش کریں...' : 'Search by visit code, house, engineer, type...'}
            className={`w-full ${isRTL ? 'pr-9 pl-8 text-right' : 'pl-9 pr-8'} py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] placeholder:text-[#64748B] transition`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute ${isRTL ? 'left-2.5' : 'right-2.5'} top-1.5 text-[#64748B] hover:text-[#0F172A] p-0.5 rounded hover:bg-[#F1F5F9] transition cursor-pointer`}
              title={isRTL ? 'تلاش ختم کریں' : 'Clear search'}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Visits Table */}
      <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="overflow-x-auto w-full min-w-0">
          <table className="w-full table-auto border-collapse text-xs min-w-[840px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#064E3B] text-white text-[11px] font-semibold uppercase tracking-wider">
                <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'دورہ نمبر' : 'Visit Code'}</th>
                <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان و ضلع' : 'House & Owner'}</th>
                <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر' : 'Field Engineer'}</th>
                <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'دورے کی نوعیت' : 'Visit Type'}</th>
                <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تاریخ و وقت' : 'Date & Time'}</th>
                <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'حیثیت و جائزہ' : 'Status'}</th>
                <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائیاں' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {paginatedVisits.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#64748B]">
                    {isRTL ? 'کوئی معائناتی دورہ ریکارڈ نہیں ہوا۔' : 'No field engineer visits recorded yet.'}
                  </td>
                </tr>
              ) : (
                paginatedVisits.map((v) => {
                  const visitTypeUrdu = {
                    'Safety Inspection': 'سیفٹی معائنہ',
                    'Final Inspection': 'حتمی معائنہ',
                    'Construction Inspection': 'تعمیراتی معائنہ',
                    'Progress Verification': 'پیش رفت کی تصدیق',
                    'Routine Milestone Audit': 'معمول کا معائنہ',
                    'Re-Visit Verification': 'دوبارہ معائنہ',
                  }[v.visitType] || v.visitType;

                  return (
                    <tr key={v.id} className="h-[44px] hover:bg-[#ECFDF5] transition align-middle">
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-bold text-[#0F172A] ltr-isolate whitespace-nowrap">#{v.id} ({v.visitCode})</div>
                        <div className="text-[11px] text-[#64748B] line-clamp-1 max-w-[160px]">{v.purpose}</div>
                      </td>

                      <td className="py-2.5 px-4">
                        <div className="font-mono font-bold text-[#064E3B] ltr-isolate whitespace-nowrap">{v.houseId}</div>
                        <div className="text-[11px] text-[#64748B] truncate max-w-[170px]">{v.ownerName} • {v.district}</div>
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <HardHat className="h-3.5 w-3.5 text-[#064E3B] shrink-0" />
                          <span className="font-semibold text-[#0F172A]">{v.engineerName}</span>
                        </div>
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            v.visitType === 'Safety Inspection'
                              ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                              : v.visitType === 'Final Inspection'
                              ? 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]'
                              : 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]'
                          }`}
                        >
                          {isRTL ? visitTypeUrdu : v.visitType}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap text-[#334155] font-medium">
                        <div className="flex flex-col gap-0.5">
                          <div className="font-semibold text-[#0F172A] ltr-isolate">{v.visitDate}</div>
                          <div className="text-[11px] text-[#64748B] ltr-isolate">{v.visitTime}</div>
                        </div>
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {v.reInspectionRequired ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]">
                            <RotateCcw className="h-3 w-3" /> {isRTL ? 'دوبارہ معائنہ' : 'Re-Inspect'}
                          </span>
                        ) : v.status === 'Completed' ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#DCFCE7] text-[#166534] border border-[#A7F3D0]">
                              <Check className="h-3 w-3" /> {isRTL ? 'مکمل شدہ' : 'Completed'}
                            </span>
                            <div className={`text-[10px] font-semibold mt-0.5 ${v.adminApproved ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                              {v.adminApproved
                                ? (isRTL ? 'ایڈمن سے منظور شدہ' : 'Admin Approved')
                                : (isRTL ? 'زیر جائزہ' : 'Pending Approval')}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]">
                            <Clock className="h-3 w-3" /> {isRTL ? 'شیڈول شدہ' : 'Scheduled'}
                          </span>
                        )}
                      </td>

                      <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                        <div className={`flex items-center ${isRTL ? 'justify-start' : 'justify-end'} gap-1.5`}>
                          <button
                            onClick={() => setSelectedVisitReport(v)}
                            className="px-3 py-1 bg-white border border-[#CBD5E1] hover:border-[#064E3B] text-[#0F172A] hover:bg-[#ECFDF5] text-xs font-semibold rounded-md transition cursor-pointer"
                          >
                            {isRTL ? 'رپورٹ دیکھیں' : 'View Report'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          totalItems={filteredVisits.length}
          currentPage={safeCurrentPage}
          onPageChange={setCurrentPage}
          isRTL={isRTL}
          itemLabel="visits"
        />
      </div>

      {/* MODAL 1: SCHEDULE VISIT */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#CBD5E1] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857] shrink-0">
              <div className="flex-1 pr-3">
                <h3 className="text-sm font-bold text-white">
                  {isRTL
                    ? 'فیلڈ انجینئر کا دورہ شیڈول کریں (Schedule Field Engineer Visit)'
                    : 'Schedule Field Engineer Visit (فیلڈ انجینئر کا دورہ شیڈول کریں)'}
                </h3>
              </div>
              <button
                onClick={() => setIsScheduleModalOpen(false)}
                className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} noValidate className="p-5 overflow-y-auto space-y-3.5">
              {Object.values(scheduleErrors).some(Boolean) && (
                <div className="p-3 rounded-md bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] font-semibold text-xs">
                  <ul className="list-disc list-inside space-y-0.5">
                    {Object.values(scheduleErrors).filter(Boolean).map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider block mb-1">
                    {isRTL ? 'گھر منتخب کریں' : 'Select House'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Select House' : 'مکان منتخب کریں'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    value={scheduleForm.houseId}
                    onChange={(e) => {
                      setScheduleForm({ ...scheduleForm, houseId: e.target.value });
                      if (scheduleErrors.houseId) setScheduleErrors((prev) => ({ ...prev, houseId: '' }));
                    }}
                    className={`w-full px-3 py-2 text-xs border rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white ${scheduleErrors.houseId ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                  >
                    {houses.length === 0 ? (
                      <option value="">No houses registered (کوئی مکان رجسٹرڈ نہیں)</option>
                    ) : (
                      houses.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.id} — {h.ownerName} ({h.district})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider block mb-1">
                    {isRTL ? 'انجینئر منتخب کریں' : 'Select Field Engineer'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Select Field Engineer' : 'فیلڈ انجینئر منتخب کریں'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    value={scheduleForm.engineerId}
                    onChange={(e) => {
                      setScheduleForm({ ...scheduleForm, engineerId: e.target.value });
                      if (scheduleErrors.engineerId) setScheduleErrors((prev) => ({ ...prev, engineerId: '' }));
                    }}
                    className={`w-full px-3 py-2 text-xs border rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white ${scheduleErrors.engineerId ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                  >
                    <option value="">-- Select Field Engineer (فیلڈ انجینئر منتخب کریں) --</option>
                    {engineers.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name} ({eng.assignedDivision})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider block mb-1">
                    {isRTL ? 'دورے کی تاریخ' : 'Visit Date'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Visit Date' : 'دورے کی تاریخ'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="date"
                    value={scheduleForm.visitDate}
                    onChange={(e) => {
                      setScheduleForm({ ...scheduleForm, visitDate: e.target.value });
                      if (scheduleErrors.visitDate) setScheduleErrors((prev) => ({ ...prev, visitDate: '' }));
                    }}
                    className={`w-full px-3 py-2 text-xs border rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white ${scheduleErrors.visitDate ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider block mb-1">
                    {isRTL ? 'دورے کا وقت' : 'Visit Time'}{' '}
                    <span className="font-normal normal-case tracking-normal text-[#475569]">
                      ({isRTL ? 'Visit Time' : 'دورے کا وقت'})
                    </span>{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="text"
                    value={scheduleForm.visitTime}
                    onChange={(e) => {
                      setScheduleForm({ ...scheduleForm, visitTime: e.target.value });
                      if (scheduleErrors.visitTime) setScheduleErrors((prev) => ({ ...prev, visitTime: '' }));
                    }}
                    placeholder="10:30 AM"
                    className={`w-full px-3 py-2 text-xs border rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] bg-white ${scheduleErrors.visitTime ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider block mb-1">
                  {isRTL ? 'معائنے کی قسم' : 'Visit Type'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#475569]">
                    ({isRTL ? 'Visit Type' : 'معائنے کی قسم'})
                  </span>{' '}
                  <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  value={scheduleForm.visitType}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, visitType: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md font-semibold focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                >
                  <option value="Construction Inspection">Construction Inspection (تعمیراتی معائنہ)</option>
                  <option value="Progress Verification">Progress Verification (پیش رفت کی تصدیق)</option>
                  <option value="Safety Inspection">Safety Inspection (حفاظتی معائنہ)</option>
                  <option value="Final Inspection">Final Inspection (حتمی معائنہ)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider block mb-1">
                  {isRTL ? 'مقصد / ہدایات' : 'Purpose / Engineer Notes'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#475569]">
                    ({isRTL ? 'Purpose / Engineer Notes' : 'مقصد / ہدایات'})
                  </span>
                </label>
                <textarea
                  value={scheduleForm.notes}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })}
                  placeholder="Enter visit focus area or inspection instructions... (دورے کا مقصد یا معائنے کی ہدایات درج کریں...)"
                  rows={2}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="px-4 py-2 rounded-md border border-[#CBD5E1] text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] transition cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں (Cancel)' : 'Cancel (منسوخ کریں)'}
                </button>
                <button
                  type="submit"
                  disabled={submitting || houses.length === 0}
                  className="px-4 py-2 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? (isRTL ? 'محفوظ ہو رہا ہے... (Saving...)' : 'Saving... (محفوظ ہو رہا ہے...)')
                    : (isRTL ? 'دورہ محفوظ کریں (Schedule Visit)' : 'Schedule Visit (دورہ محفوظ کریں)')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: VISIT REPORT VIEWER */}
      {selectedVisitReport && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#CBD5E1] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857] shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-md bg-[#047857] border border-white/20 text-white flex items-center justify-center">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-white">
                      {isRTL ? 'معائنہ رپورٹ' : 'Visit Report'}: #{selectedVisitReport.id}
                    </h2>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#DBEAFE] text-[#1E40AF]">
                      {selectedVisitReport.visitType}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-100">
                    {selectedVisitReport.houseId} — {selectedVisitReport.ownerName} ({selectedVisitReport.district})
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedVisitReport(null)}
                className="p-1.5 rounded-md text-emerald-100 hover:text-white hover:bg-[#047857] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-[#F8FAFC] rounded-md border border-[#E2E8F0]">
                <span className="text-[10px] text-[#64748B] font-semibold uppercase">{isRTL ? 'فیلڈ انجینئر' : 'Field Engineer'}</span>
                <div className="font-bold text-[#0F172A] mt-0.5">{selectedVisitReport.engineerName}</div>
              </div>
              <div className="p-3 bg-[#F8FAFC] rounded-md border border-[#E2E8F0]">
                <span className="text-[10px] text-[#64748B] font-semibold uppercase">{isRTL ? 'تاریخ اور وقت' : 'Date & Time'}</span>
                <div className="font-bold text-[#0F172A] mt-0.5">{selectedVisitReport.visitDate} ({selectedVisitReport.visitTime})</div>
              </div>
              <div className="p-3 bg-[#F8FAFC] rounded-md border border-[#E2E8F0]">
                <span className="text-[10px] text-[#64748B] font-semibold uppercase">{isRTL ? 'مرحلہ' : 'Stage'}</span>
                <div className="font-bold text-[#0F172A] mt-0.5">{selectedVisitReport.stage}</div>
              </div>
              <div className="p-3 bg-[#ECFDF5] rounded-md border border-[#A7F3D0]">
                <span className="text-[10px] text-[#064E3B] font-semibold uppercase">{isRTL ? 'پیش رفت' : 'Reported Progress'}</span>
                <div className="font-bold text-[#15803D] mt-0.5">{selectedVisitReport.progressPctReported}%</div>
              </div>
            </div>

            <div className="p-3.5 bg-[#F8FAFC] rounded-md border border-[#CBD5E1] text-xs text-[#0F172A]">
              <strong className="text-[#064E3B] block mb-1">{isRTL ? 'انجینئر کے ریمارکس' : 'Engineer Remarks / Purpose'}:</strong>
              {selectedVisitReport.purpose || 'No remarks recorded.'}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedVisitReport(null)}
                  className="px-4 py-1.5 rounded-md border border-[#CBD5E1] text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] transition cursor-pointer"
                >
                  {isRTL ? 'بند کریں' : 'Close'}
                </button>

                <button
                  type="button"
                  onClick={() => generateEngineerVisitCertificatePdf(selectedVisitReport)}
                  className="px-4 py-1.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#064E3B] hover:bg-[#DCFCE7] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#064E3B]" />
                  <span>{isRTL ? 'سرٹیفکیٹ پی ڈی ایف' : 'Download Certificate PDF'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReInspectionModalVisit(selectedVisitReport)}
                  className="px-4 py-1.5 rounded-md bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] hover:bg-red-200 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isRTL ? 'دوبارہ معائنہ' : 'Request Re-Inspection'}</span>
                </button>

                {!selectedVisitReport.adminApproved && (
                  <button
                    type="button"
                    onClick={async () => {
                      await approveVisitReport(selectedVisitReport.id);
                      setSelectedVisitReport({ ...selectedVisitReport, status: 'Completed', adminApproved: true });
                    }}
                    className="px-4 py-1.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{isRTL ? 'رپورٹ منظور کریں' : 'Approve Visit'}</span>
                  </button>
                )}
              </div>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: REQUEST RE-INSPECTION */}
      {reInspectionModalVisit && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#CBD5E1] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857]">
              <h3 className="text-sm font-bold text-white">
                {isRTL
                  ? `دوبارہ معائنے کی درخواست (Request Re-Inspection): #${reInspectionModalVisit.id}`
                  : `Request Re-Inspection (دوبارہ معائنے کی درخواست): #${reInspectionModalVisit.id}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setReInspectionModalVisit(null);
                  setScheduleErrors((prev) => ({ ...prev, reInspectionReason: false }));
                }}
                className="p-1 rounded-md text-emerald-100 hover:text-white hover:bg-[#047857] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleReInspectionSubmit} noValidate className="p-5 space-y-4">
              {scheduleErrors.reInspectionReason && (
                <div className="rounded-md bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-xs font-semibold text-[#991B1B]">
                  Please specify the reason for re-inspection before submitting. (براہ کرم دوبارہ معائنے کی وجہ درج کریں۔)
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider block mb-1.5">
                  {isRTL ? 'دوبارہ معائنے کی وجہ' : 'Reason for Re-Inspection'}{' '}
                  <span className="font-normal normal-case tracking-normal text-[#475569]">
                    ({isRTL ? 'Reason for Re-Inspection' : 'دوبارہ معائنے کی وجہ'})
                  </span>{' '}
                  <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  value={reInspectionReason}
                  onChange={(e) => {
                    setReInspectionReason(e.target.value);
                    setScheduleErrors((prev) => ({ ...prev, reInspectionReason: false }));
                  }}
                  placeholder="Specify deficiencies to verify on site... (سائٹ پر تصدیق کے لیے نقائص کی تفصیل لکھیں...)"
                  rows={3}
                  className={`w-full px-3 py-2 text-xs bg-white border rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] ${scheduleErrors.reInspectionReason ? 'border-[#B91C1C]' : 'border-[#CBD5E1]'}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setReInspectionModalVisit(null);
                    setScheduleErrors((prev) => ({ ...prev, reInspectionReason: false }));
                  }}
                  className="px-4 py-1.5 rounded-md border border-[#CBD5E1] text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] transition cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں (Cancel)' : 'Cancel (منسوخ کریں)'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {isRTL ? 'حکم بھیجیں (Send Re-Inspection Order)' : 'Send Re-Inspection Order (حکم بھیجیں)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
