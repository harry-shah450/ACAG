import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { reportsApi } from '../../api/endpoints';
import { generateDprPdf, generateDomainPdf } from '../../utils/pdfGenerator';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
import { ALL_PUNJAB_DISTRICTS } from '../../constants/acag';
import {
  FileSpreadsheet,
  Download,
  Calendar,
  Filter,
  Printer,
  Building2,
  ShieldAlert,
  HardHat,
  Search,
  X
} from 'lucide-react';

export const ReportsAnalytics = () => {
  const { isRTL } = useLanguage();
  const { houses, safetyIssues, engineers, visits, showToast } = useDashboardData();

  const [reportDomain, setReportDomain] = useState('CONSTRUCTION'); // CONSTRUCTION | SAFETY | ENGINEERS
  const [dateRange, setDateRange] = useState('YTD');
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDprModalOpen, setIsDprModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [dprPage, setDprPage] = useState(1);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [downloadingDpr, setDownloadingDpr] = useState(false);

  useEffect(() => {
    setCurrentPage(1);
  }, [reportDomain, dateRange, districtFilter, searchQuery]);

  const districtsList = Array.from(
    new Set([...ALL_PUNJAB_DISTRICTS, ...houses.map((h) => h.district).filter(Boolean)])
  ).sort();

  const triggerBlobDownload = async (responseOrBlob, filename, mimeType) => {
    const raw = responseOrBlob instanceof Blob
      ? responseOrBlob
      : (responseOrBlob && responseOrBlob.data instanceof Blob ? responseOrBlob.data : null);
    const blob = raw || new Blob([responseOrBlob], mimeType ? { type: mimeType } : undefined);

    if (!blob || blob.size === 0) {
      throw new Error('Downloaded file was empty.');
    }
    if (blob.type && (blob.type.includes('application/json') || blob.type.includes('text/html'))) {
      const text = await blob.text();
      let msg = 'Invalid report response format received from server.';
      try {
        const parsed = JSON.parse(text);
        if (parsed?.message) msg = parsed.message;
      } catch {
        // non-JSON response (e.g. HTML)
      }
      throw new Error(msg);
    }

    const typedBlob = mimeType && blob.type !== mimeType ? new Blob([blob], { type: mimeType }) : blob;
    const url = window.URL.createObjectURL(typedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };

  // Real Backend District-Wise Excel (.xlsx)
  const handleDownloadDistrictExcel = async () => {
    setDownloadingExcel(true);
    try {
      const params = {};
      if (districtFilter !== 'ALL') {
        params.district = districtFilter;
      }
      const res = await reportsApi.downloadDistrictExcel(params);
      await triggerBlobDownload(
        res,
        `ACAG_District_Progress_${districtFilter === 'ALL' ? 'Punjab' : districtFilter}.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      showToast('District Excel report (.xlsx) downloaded.');
    } catch (err) {
      console.error('Excel download failed:', err);
      showToast(err?.message || (isRTL ? 'ایکسل فائل ڈاؤن لوڈ نہیں ہو سکی' : 'Failed to download District Excel report from server.'), 'error');
    } finally {
      setDownloadingExcel(false);
    }
  };

  // Real Backend DPR PDF (/reports/dpr/)
  const handleDownloadServerDprPdf = async () => {
    setDownloadingDpr(true);
    try {
      const params = {
        date: new Date().toISOString().split('T')[0],
        scope: districtFilter === 'ALL' ? 'ALL' : 'DISTRICT',
        ...(districtFilter !== 'ALL' ? { scope_value: districtFilter } : {}),
      };
      const res = await reportsApi.downloadDPR(params);
      await triggerBlobDownload(res, `ACAG_DPR_${params.date}.pdf`, 'application/pdf');
      showToast('Daily Progress Report (PDF) downloaded.');
    } catch (err) {
      console.warn('Server DPR fallback to client PDF:', err);
      generateDprPdf({
        houses,
        engineers,
        visits,
        safetyIssues,
        date: new Date().toISOString().split('T')[0],
        scope: districtFilter === 'ALL' ? 'Punjab Province (All Divisions)' : `${districtFilter} District`,
      });
      showToast('Daily Progress Report (PDF) generated.');
    } finally {
      setDownloadingDpr(false);
    }
  };

  const handleExportDomainPdf = () => {
    generateDomainPdf({
      domain: reportDomain,
      houses: filteredHouses,
      safetyIssues: filteredSafety,
      engineers: filteredEngineers,
      dateRange: dateRange === '7DAYS' ? 'Last 7 Days' : dateRange === '30DAYS' ? 'Last 30 Days' : dateRange === 'YTD' ? 'Year-to-Date' : 'All Time',
      districtFilter: districtFilter === 'ALL' ? 'All Punjab Districts' : districtFilter,
    });
    showToast(`${reportDomain} summary PDF exported.`);
  };

  const filteredHouses = houses.filter((h) => {
    const matchDist = districtFilter === 'ALL' || h.district === districtFilter;
    const q = searchQuery.toLowerCase();
    const matchSearch = !searchQuery.trim() ||
      String(h.id || '').toLowerCase().includes(q) ||
      String(h.ownerName || '').toLowerCase().includes(q) ||
      String(h.ownerCnic || '').toLowerCase().includes(q) ||
      String(h.district || '').toLowerCase().includes(q) ||
      String(h.stage || '').toLowerCase().includes(q);
    return matchDist && matchSearch;
  });

  const filteredSafety = safetyIssues.filter((s) => {
    const q = searchQuery.toLowerCase();
    return !searchQuery.trim() ||
      String(s.id || '').toLowerCase().includes(q) ||
      String(s.houseId || '').toLowerCase().includes(q) ||
      String(s.issueType || '').toLowerCase().includes(q) ||
      String(s.assignedEngineer || '').toLowerCase().includes(q) ||
      String(s.severity || '').toLowerCase().includes(q);
  });

  const filteredEngineers = engineers.filter((e) => {
    const q = searchQuery.toLowerCase();
    return !searchQuery.trim() ||
      String(e.name || '').toLowerCase().includes(q) ||
      String(e.pecNo || '').toLowerCase().includes(q) ||
      String(e.assignedDivision || '').toLowerCase().includes(q) ||
      String(e.phone || '').toLowerCase().includes(q);
  });

  const completedRate = houses.length > 0
    ? Math.round((houses.filter((h) => h.status === 'Completed').length / houses.length) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <div className="bg-[#064E3B] rounded-[8px] px-5 py-3.5 border border-[#047857] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 text-white">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#047857] text-[#ECFDF5] border border-white/20 uppercase tracking-wider">
              {isRTL ? 'اے سی اے جی سرکاری رپورٹس' : 'ACAG Official Analytics & Compliance'}
            </span>
          </div>
          <h1 className="text-lg font-bold text-white tracking-tight mt-1">
            {isRTL ? 'رپورٹس و اینالیٹکس سینٹر' : 'Reports & Analytics Center'}
          </h1>
          <p className="text-xs text-emerald-100/90 mt-0.5">
            {isRTL
              ? 'ڈیٹا بیس سے براہ راست روزانہ پیشرفت رپورٹ (DPR PDF) اور ضلع وار ایکسل (.xlsx) ڈاؤن لوڈ کریں'
              : 'Generate and download Daily Progress Reports (PDF) and District-Wise Excel (.xlsx) exports directly from the Django database'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsDprModalOpen(true)}
            className="px-3 py-1.5 bg-[#047857] border border-white/20 hover:bg-[#047857]/80 text-white text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-emerald-100" />
            <span>{isRTL ? 'ڈی پی آر پیش نظارہ' : 'Preview DPR (PDF)'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadServerDprPdf}
            disabled={downloadingDpr}
            className="px-3 py-1.5 bg-white hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5 text-[#064E3B]" />
            <span>{downloadingDpr ? 'Generating...' : (isRTL ? 'ڈی پی آر پی ڈی ایف ڈاؤن لوڈ' : 'Download DPR (PDF)')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadDistrictExcel}
            disabled={downloadingExcel}
            className="px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] border border-white/20 text-white text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-100" />
            <span>{downloadingExcel ? 'Exporting...' : (isRTL ? 'ضلع وار ایکسل (.xlsx)' : 'District Excel (.xlsx)')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportDomainPdf}
            className="px-3.5 py-1.5 bg-white hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isRTL ? 'موجودہ ٹیب پی ڈی ایف' : `Download ${reportDomain} PDF`}</span>
          </button>
        </div>
      </div>

      {/* Domain Navigation Tabs (Clean: Construction, Safety, Engineers only) */}
      <div className="flex items-center gap-1.5 border-b border-[#CBD5E1] pb-1 overflow-x-auto">
        {[
          { id: 'CONSTRUCTION', label: isRTL ? 'تعمیراتی پیشرفت' : 'Construction Progress', icon: Building2 },
          { id: 'SAFETY', label: isRTL ? 'سیفٹی و تعمیل' : 'Safety & Compliance', icon: ShieldAlert },
          { id: 'ENGINEERS', label: isRTL ? 'فیلڈ انجینئرز کارکردگی' : 'Engineer Scorecards', icon: HardHat },
        ].map((domain) => {
          const Icon = domain.icon;
          const isActive = reportDomain === domain.id;
          return (
            <button
              key={domain.id}
              onClick={() => {
                setReportDomain(domain.id);
                setSearchQuery('');
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition flex items-center gap-2 cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-[#064E3B] text-white'
                  : 'bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{domain.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-3.5 rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className={`h-4 w-4 text-[#64748B] absolute ${isRTL ? 'right-3' : 'left-3'} top-2`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'ریکارڈ تلاش کریں...' : `Search in ${reportDomain.toLowerCase()}...`}
            className={`w-full ${isRTL ? 'pr-9 pl-8 text-right' : 'pl-9 pr-8'} py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] text-[#0F172A] transition`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute ${isRTL ? 'left-2.5' : 'right-2.5'} top-1.5 text-[#64748B] hover:text-[#0F172A] text-xs font-bold`}
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          <div className="flex items-center gap-1 bg-[#F8FAFC] px-2.5 py-1 rounded-md border border-[#CBD5E1] text-xs">
            <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
            <span className="text-[11px] font-semibold text-[#64748B]">{isRTL ? 'مدت:' : 'Period:'}</span>
            {['7DAYS', '30DAYS', 'YTD', 'ALL'].map((r) => (
              <button
                key={r}
                onClick={() => setDateRange(r)}
                className={`px-2 py-0.5 text-[11px] font-semibold rounded transition cursor-pointer ${
                  dateRange === r ? 'bg-[#064E3B] text-white' : 'text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                {r === '7DAYS' ? '7D' : r === '30DAYS' ? '30D' : r === 'YTD' ? 'YTD' : (isRTL ? 'تمام' : 'All')}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-md border border-[#CBD5E1] text-xs">
            <Filter className="h-3.5 w-3.5 text-[#064E3B]" />
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="bg-transparent border-none text-xs font-semibold text-[#0F172A] focus:ring-0 cursor-pointer p-0"
            >
              <option value="ALL">{isRTL ? 'تمام اضلاع' : 'All 41 Districts'}</option>
              {districtsList.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* DOMAIN 1: CONSTRUCTION REPORT */}
      {reportDomain === 'CONSTRUCTION' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <span className="text-[11px] text-[#64748B] font-semibold uppercase">{isRTL ? 'کل مکانات' : 'Total Houses Mapped'}</span>
              <div className="text-2xl font-bold text-[#0F172A] mt-0.5">{houses.length}</div>
            </div>
            <div className="p-4 bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <span className="text-[11px] text-[#64748B] font-semibold uppercase">{isRTL ? 'تکمیل کی شرح' : 'Completion Rate'}</span>
              <div className="text-2xl font-bold text-[#15803D] mt-0.5">{completedRate}%</div>
            </div>
            <div className="p-4 bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <span className="text-[11px] text-[#64748B] font-semibold uppercase">{isRTL ? 'زیر تعمیر' : 'Under Construction'}</span>
              <div className="text-2xl font-bold text-[#1D4ED8] mt-0.5">
                {houses.filter((h) => h.status === 'Under Construction').length}
              </div>
            </div>
            <div className="p-4 bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <span className="text-[11px] text-[#64748B] font-semibold uppercase">{isRTL ? 'کھلے سیفٹی مسائل والے مکانات' : 'Sites with Safety Flags'}</span>
              <div className="text-2xl font-bold text-[#B91C1C] mt-0.5">
                {houses.filter((h) => h.safetyIssuesCount > 0).length}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="overflow-x-auto w-full min-w-0">
              <table className="w-full table-auto border-collapse text-xs min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#064E3B] text-white text-[11px] font-semibold uppercase tracking-wider">
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان نمبر' : 'House ID'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مالک کا نام' : 'Owner Name'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ضلع / ڈویژن' : 'District / Division'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'قسم' : 'Project Type'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'موجودہ مرحلہ' : 'Current Stage'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'پیش رفت %' : 'Progress %'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredHouses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#64748B] font-medium">
                        {isRTL ? 'کوئی مکان نہیں ملا۔' : 'No houses matching your filter criteria.'}
                      </td>
                    </tr>
                  ) : (
                    paginateItems(filteredHouses, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((h) => (
                      <tr key={h.id} className="h-[44px] hover:bg-[#ECFDF5] transition align-middle">
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#064E3B]">{h.id}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#0F172A]">{h.ownerName}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#475569]">{h.district}, {h.division}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#475569]">{h.projectTypeLabel}</td>
                        <td className="py-2.5 px-4 font-semibold text-[#0F172A]">{h.stage}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#15803D]">{h.progressPct}%</td>
                        <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F8FAFC] text-[#334155] border border-[#CBD5E1]">
                            {h.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredHouses.length}
              currentPage={paginateItems(filteredHouses, currentPage, DEFAULT_PAGE_SIZE).currentPage}
              onPageChange={setCurrentPage}
              isRTL={isRTL}
              itemLabel="houses"
            />
          </div>
        </div>
      )}

      {/* DOMAIN 2: SAFETY REPORT */}
      {reportDomain === 'SAFETY' && (
        <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#064E3B] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'واقعہ آئی ڈی' : 'Incident ID'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان آئی ڈی' : 'House ID'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'خرابی کی تفصیل' : 'Issue Type'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'شدت' : 'Severity'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'متعلقہ انجینئر' : 'Assigned Engineer'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredSafety.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#64748B] font-medium">
                      {isRTL ? 'کوئی سیفٹی مسئلہ نہیں ملا۔' : 'No safety incidents recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  paginateItems(filteredSafety, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((s) => (
                    <tr key={s.id} className="h-[44px] hover:bg-[#ECFDF5] transition align-middle">
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#0F172A]">{s.id}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#064E3B]">{s.houseId}</td>
                      <td className="py-2.5 px-4 font-semibold text-[#0F172A]">{s.issueType}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#B91C1C]">{s.severity}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-[#475569]">{s.assignedEngineer}</td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'} font-semibold text-[#0F172A]`}>{s.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={filteredSafety.length}
            currentPage={paginateItems(filteredSafety, currentPage, DEFAULT_PAGE_SIZE).currentPage}
            onPageChange={setCurrentPage}
            isRTL={isRTL}
            itemLabel="incidents"
          />
        </div>
      )}

      {/* DOMAIN 3: ENGINEER SCORECARDS REPORT */}
      {reportDomain === 'ENGINEERS' && (
        <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#064E3B] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر کا نام' : 'Engineer Name'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'رجسٹریشن نمبر' : 'Reg No'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ڈویژن / ضلع' : 'Division / District'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تفویض مکانات' : 'Assigned Houses'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکمل دورے' : 'Completed Visits'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredEngineers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#64748B] font-medium">
                      {isRTL ? 'کوئی انجینئر نہیں ملا۔' : 'No engineers found matching your search.'}
                    </td>
                  </tr>
                ) : (
                  paginateItems(filteredEngineers, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((e) => (
                    <tr key={e.id} className="h-[44px] hover:bg-[#ECFDF5] transition align-middle">
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#0F172A]">{e.name}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#475569]">{e.pecNo}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#0F172A]">{e.assignedDivision} {e.assignedDistrict ? `(${e.assignedDistrict})` : ''}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#1D4ED8]">{e.assignedHousesCount}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#15803D]">{e.completedVisits}</td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'} font-semibold text-[#15803D]`}>{e.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={filteredEngineers.length}
            currentPage={paginateItems(filteredEngineers, currentPage, DEFAULT_PAGE_SIZE).currentPage}
            onPageChange={setCurrentPage}
            isRTL={isRTL}
            itemLabel="engineers"
          />
        </div>
      )}

      {/* MODAL: DAILY PROGRESS REPORT (DPR) PREVIEW */}
      {isDprModalOpen && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#CBD5E1] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#064E3B] border-b border-[#047857] text-white shrink-0">
              <div>
                <h2 className="text-base font-bold text-white">
                  {isRTL ? 'یومیہ پیشرفت رپورٹ (DPR)' : 'Daily Progress Report (DPR) — Live Database Summary'}
                </h2>
                <p className="text-[11px] text-emerald-100">
                  {new Date().toISOString().split('T')[0]} • {districtFilter === 'ALL' ? 'All Punjab' : districtFilter}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDprModalOpen(false)}
                className="p-1.5 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Clean KPI Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#CBD5E1]">
                  <span className="text-[#64748B] font-semibold uppercase text-[10px] block">{isRTL ? 'کل مکانات' : 'Total Houses'}</span>
                  <span className="text-xl font-bold text-[#0F172A]">{houses.length}</span>
                </div>
                <div className="p-3 rounded-md bg-[#ECFDF5] border border-[#A7F3D0]">
                  <span className="text-[#064E3B] font-semibold uppercase text-[10px] block">{isRTL ? 'مکمل مکانات' : 'Completed'}</span>
                  <span className="text-xl font-bold text-[#15803D]">{houses.filter((h) => h.status === 'Completed').length}</span>
                </div>
                <div className="p-3 rounded-md bg-[#DBEAFE]/50 border border-[#93C5FD]">
                  <span className="text-[#1E40AF] font-semibold uppercase text-[10px] block">{isRTL ? 'فیلڈ دورے' : 'Total Visits'}</span>
                  <span className="text-xl font-bold text-[#1D4ED8]">{visits.length}</span>
                </div>
                <div className="p-3 rounded-md bg-[#FEE2E2]/50 border border-[#FCA5A5]">
                  <span className="text-[#991B1B] font-semibold uppercase text-[10px] block">{isRTL ? 'کھلے سیفٹی مسائل' : 'Open Safety'}</span>
                  <span className="text-xl font-bold text-[#B91C1C]">{safetyIssues.filter((s) => s.status === 'Open').length}</span>
                </div>
              </div>

              {/* Registered Houses Snapshot */}
              <div className="border border-[#CBD5E1] rounded-lg overflow-hidden">
                <div className="px-4 py-2 bg-[#064E3B] text-white font-semibold text-xs">
                  {isRTL ? 'رجسٹرڈ مکانات کی فہرست' : 'Registered Houses Snapshot'} ({houses.length})
                </div>
                <div className="overflow-x-auto max-h-64">
                  <table className="w-full table-auto border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] text-[11px] uppercase">
                        <th className="py-2 px-3 text-left whitespace-nowrap">House ID</th>
                        <th className="py-2 px-3 text-left whitespace-nowrap">Owner</th>
                        <th className="py-2 px-3 text-left whitespace-nowrap">District</th>
                        <th className="py-2 px-3 text-left whitespace-nowrap">Stage</th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">Progress</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {paginateItems(houses, dprPage, DEFAULT_PAGE_SIZE).paginatedItems.map((h) => (
                        <tr key={h.id} className="hover:bg-[#ECFDF5]">
                          <td className="py-2 px-3 whitespace-nowrap font-mono font-bold text-[#064E3B]">{h.id}</td>
                          <td className="py-2 px-3 whitespace-nowrap font-semibold text-[#0F172A]">{h.ownerName}</td>
                          <td className="py-2 px-3 whitespace-nowrap text-[#475569]">{h.district}</td>
                          <td className="py-2 px-3 text-[#0F172A]">{h.stage}</td>
                          <td className="py-2 px-3 whitespace-nowrap text-right font-bold text-[#15803D]">{h.progressPct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  totalItems={houses.length}
                  currentPage={paginateItems(houses, dprPage, DEFAULT_PAGE_SIZE).currentPage}
                  onPageChange={setDprPage}
                  isRTL={isRTL}
                  itemLabel="houses"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsDprModalOpen(false)}
                  className="px-4 py-1.5 rounded-md border border-[#CBD5E1] text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                >
                  {isRTL ? 'بند کریں' : 'Close'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadServerDprPdf}
                  className="px-4 py-1.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isRTL ? 'پی ڈی ایف ڈاؤن لوڈ کریں' : 'Download Official DPR PDF'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
