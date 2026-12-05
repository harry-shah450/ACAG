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
  const [dateRange, setDateRange] = useState('ALL');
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
        houses: filteredHouses,
        engineers: filteredEngineers,
        visits: filteredVisits,
        safetyIssues: filteredSafety,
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

  const matchesDateRange = (dateCandidates) => {
    if (dateRange === 'ALL') return true;
    const now = new Date();
    let cutoff = null;
    if (dateRange === '7DAYS') {
      cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    } else if (dateRange === '30DAYS') {
      cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
    } else if (dateRange === 'YTD') {
      cutoff = new Date(now.getFullYear(), 0, 1);
    }
    if (!cutoff) return true;

    const validDates = (Array.isArray(dateCandidates) ? dateCandidates : [dateCandidates])
      .filter(Boolean)
      .map((val) => {
        const s = String(val).trim();
        // Parse YYYY-MM-DD as local midnight to avoid UTC offset edge shifts
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
        if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        const parsed = new Date(s);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      })
      .filter(Boolean);

    if (validDates.length === 0) return false;
    return validDates.some((d) => d >= cutoff);
  };

  const houseDistrictById = new Map(houses.map((h) => [String(h.id), h.district]));

  const filteredHouses = houses.filter((h) => {
    const matchDist = districtFilter === 'ALL' || h.district === districtFilter;
    const matchDate = matchesDateRange([
      h.lastInspectionDate,
      h.lastSafetyInspection,
      h.stageStartDate,
      h.startDate,
      h.updatedAt,
      h.createdAt,
    ]);
    const q = searchQuery.toLowerCase();
    const matchSearch = !searchQuery.trim() ||
      String(h.id || '').toLowerCase().includes(q) ||
      String(h.ownerName || '').toLowerCase().includes(q) ||
      String(h.ownerCnic || '').toLowerCase().includes(q) ||
      String(h.district || '').toLowerCase().includes(q) ||
      String(h.stage || '').toLowerCase().includes(q);
    return matchDist && matchDate && matchSearch;
  });

  const filteredSafety = safetyIssues.filter((s) => {
    const issueDist = s.district || houseDistrictById.get(String(s.houseId)) || '';
    const matchDist = districtFilter === 'ALL' || issueDist === districtFilter;
    const matchDate = matchesDateRange([s.reportedDate, s.createdAt, s.resolvedAt]);
    const q = searchQuery.toLowerCase();
    const matchSearch = !searchQuery.trim() ||
      String(s.id || '').toLowerCase().includes(q) ||
      String(s.houseId || '').toLowerCase().includes(q) ||
      String(s.issueType || '').toLowerCase().includes(q) ||
      String(s.assignedEngineer || '').toLowerCase().includes(q) ||
      String(s.severity || '').toLowerCase().includes(q);
    return matchDist && matchDate && matchSearch;
  });

  const filteredEngineers = engineers.filter((e) => {
    const matchDist =
      districtFilter === 'ALL' ||
      e.assignedDistrict === districtFilter ||
      e.assignedDivision === districtFilter;
    const engVisitDates = (visits || [])
      .filter((v) => String(v.engineerId || '') === String(e.id))
      .map((v) => v.visitDate);
    const matchDate = matchesDateRange([e.createdAt, ...engVisitDates]);
    const q = searchQuery.toLowerCase();
    const matchSearch = !searchQuery.trim() ||
      String(e.name || '').toLowerCase().includes(q) ||
      String(e.pecNo || '').toLowerCase().includes(q) ||
      String(e.assignedDivision || '').toLowerCase().includes(q) ||
      String(e.phone || '').toLowerCase().includes(q);
    return matchDist && matchDate && matchSearch;
  });

  const filteredVisits = (visits || []).filter((v) => {
    const matchDist = districtFilter === 'ALL' || v.district === districtFilter;
    const matchDate = matchesDateRange([v.visitDate]);
    return matchDist && matchDate;
  });

  const completedRate = filteredHouses.length > 0
    ? Math.round((filteredHouses.filter((h) => h.status === 'Completed').length / filteredHouses.length) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 text-white">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0F6B3E] text-[#F0F3FF] border border-white/20 uppercase tracking-wider">
              {isRTL ? 'اے سی اے جی سرکاری رپورٹس' : 'ACAG Official Analytics & Compliance'}
            </span>
          </div>
          <h1 className="text-lg font-bold text-white tracking-tight mt-1">
            {isRTL ? 'رپورٹس و اینالیٹکس سینٹر' : 'Reports & Analytics Center'}
          </h1>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {isRTL
              ? 'ڈیٹا بیس سے براہ راست روزانہ پیشرفت رپورٹ (DPR PDF) اور ضلع وار ایکسل (.xlsx) ڈاؤن لوڈ کریں'
              : 'Generate and download Daily Progress Reports (PDF) and District-Wise Excel (.xlsx) exports directly from the Django database'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsDprModalOpen(true)}
            className="px-3 py-1.5 bg-[#0F6B3E] border border-white/20 hover:bg-[#0F6B3E]/80 text-white text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-[#95E9B0]" />
            <span>{isRTL ? 'ڈی پی آر پیش نظارہ' : 'Preview DPR (PDF)'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadServerDprPdf}
            disabled={downloadingDpr}
            className="px-3 py-1.5 bg-white hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5 text-[#00512C]" />
            <span>{downloadingDpr ? 'Generating...' : (isRTL ? 'ڈی پی آر پی ڈی ایف ڈاؤن لوڈ' : 'Download DPR (PDF)')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadDistrictExcel}
            disabled={downloadingExcel}
            className="px-3 py-1.5 bg-[#0F6B3E] hover:bg-[#00512C] border border-white/20 text-white text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#95E9B0]" />
            <span>{downloadingExcel ? 'Exporting...' : (isRTL ? 'ضلع وار ایکسل (.xlsx)' : 'District Excel (.xlsx)')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportDomainPdf}
            className="px-3.5 py-1.5 bg-white hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isRTL ? 'موجودہ ٹیب پی ڈی ایف' : `Download ${reportDomain} PDF`}</span>
          </button>
        </div>
      </div>

      {/* Domain Navigation Tabs (Clean: Construction, Safety, Engineers only) */}
      <div className="flex items-center gap-1.5 border-b border-[#BFC9BE] pb-1 overflow-x-auto">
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
                  ? 'bg-[#00512C] text-white'
                  : 'bg-white border border-[#BFC9BE] text-[#3F4941] hover:bg-[#FBF9F8]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{domain.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-3.5 rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className={`h-4 w-4 text-[#6F7A70] absolute ${isRTL ? 'right-3' : 'left-3'} top-2`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'ریکارڈ تلاش کریں...' : `Search in ${reportDomain.toLowerCase()}...`}
            className={`w-full ${isRTL ? 'pr-9 pl-8 text-right' : 'pl-9 pr-8'} py-1.5 text-xs bg-white border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] transition`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute ${isRTL ? 'left-2.5' : 'right-2.5'} top-1.5 text-[#6F7A70] hover:text-[#111C2D] text-xs font-bold`}
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          <div className="flex items-center gap-1 bg-[#F0F3FF] px-2.5 py-1 rounded-md border border-[#BFC9BE] text-xs">
            <Calendar className="h-3.5 w-3.5 text-[#6F7A70]" />
            <span className="text-[11px] font-semibold text-[#6F7A70]">{isRTL ? 'مدت:' : 'Period:'}</span>
            {['7DAYS', '30DAYS', 'YTD', 'ALL'].map((r) => (
              <button
                key={r}
                onClick={() => setDateRange(r)}
                className={`px-2 py-0.5 text-[11px] font-semibold rounded transition cursor-pointer ${
                  dateRange === r ? 'bg-[#00512C] text-white' : 'text-[#3F4941] hover:bg-[#E8EEFF]'
                }`}
              >
                {r === '7DAYS' ? '7D' : r === '30DAYS' ? '30D' : r === 'YTD' ? 'YTD' : (isRTL ? 'تمام' : 'All')}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-md border border-[#BFC9BE] text-xs">
            <Filter className="h-3.5 w-3.5 text-[#00512C]" />
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="bg-transparent border-none text-xs font-semibold text-[#111C2D] focus:ring-0 cursor-pointer p-0"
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
            <div className="p-4 bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
              <span className="text-[11px] text-[#6F7A70] font-semibold uppercase">{isRTL ? 'کل مکانات' : 'Total Houses Mapped'}</span>
              <div className="text-2xl font-bold text-[#111C2D] mt-0.5">{filteredHouses.length}</div>
            </div>
            <div className="p-4 bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
              <span className="text-[11px] text-[#6F7A70] font-semibold uppercase">{isRTL ? 'تکمیل کی شرح' : 'Completion Rate'}</span>
              <div className="text-2xl font-bold text-[#0F6B3E] mt-0.5">{completedRate}%</div>
            </div>
            <div className="p-4 bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
              <span className="text-[11px] text-[#6F7A70] font-semibold uppercase">{isRTL ? 'زیر تعمیر' : 'Under Construction'}</span>
              <div className="text-2xl font-bold text-[#2563EB] mt-0.5">
                {filteredHouses.filter((h) => h.status === 'Under Construction').length}
              </div>
            </div>
            <div className="p-4 bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
              <span className="text-[11px] text-[#6F7A70] font-semibold uppercase">{isRTL ? 'کھلے سیفٹی مسائل والے مکانات' : 'Sites with Safety Flags'}</span>
              <div className="text-2xl font-bold text-[#BA1A1A] mt-0.5">
                {filteredHouses.filter((h) => h.safetyIssuesCount > 0).length}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] overflow-hidden">
            <div className="overflow-x-auto w-full min-w-0">
              <table className="w-full table-auto border-collapse text-xs min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان نمبر' : 'House ID'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مالک کا نام' : 'Owner Name'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ضلع / ڈویژن' : 'District / Division'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'قسم' : 'Project Type'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'موجودہ مرحلہ' : 'Current Stage'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'پیش رفت %' : 'Progress %'}</th>
                    <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EEFF]">
                  {filteredHouses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#6F7A70] font-medium">
                        {isRTL ? 'کوئی مکان نہیں ملا۔' : 'No houses matching your filter criteria.'}
                      </td>
                    </tr>
                  ) : (
                    paginateItems(filteredHouses, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((h) => (
                      <tr key={h.id} className="h-[44px] hover:bg-[#F0F3FF] transition align-middle">
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#00512C]">{h.id}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#111C2D]">{h.ownerName}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#3F4941]">{h.district}, {h.division}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#3F4941]">{h.projectTypeLabel}</td>
                        <td className="py-2.5 px-4 font-semibold text-[#111C2D]">{h.stage}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#0F6B3E]">{h.progressPct}%</td>
                        <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F0F3FF] text-[#3F4941] border border-[#BFC9BE]">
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
        <div className="bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'واقعہ آئی ڈی' : 'Incident ID'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان آئی ڈی' : 'House ID'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'خرابی کی تفصیل' : 'Issue Type'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'شدت' : 'Severity'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'متعلقہ انجینئر' : 'Assigned Engineer'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEFF]">
                {filteredSafety.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#6F7A70] font-medium">
                      {isRTL ? 'کوئی سیفٹی مسئلہ نہیں ملا۔' : 'No safety incidents recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  paginateItems(filteredSafety, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((s) => (
                    <tr key={s.id} className="h-[44px] hover:bg-[#F0F3FF] transition align-middle">
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#111C2D]">{s.id}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#00512C]">{s.houseId}</td>
                      <td className="py-2.5 px-4 font-semibold text-[#111C2D]">{s.issueType}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#BA1A1A]">{s.severity}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-[#3F4941]">{s.assignedEngineer}</td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'} font-semibold text-[#111C2D]`}>{s.status}</td>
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
        <div className="bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر کا نام' : 'Engineer Name'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'رجسٹریشن نمبر' : 'Reg No'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ڈویژن / ضلع' : 'Division / District'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تفویض مکانات' : 'Assigned Houses'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکمل دورے' : 'Completed Visits'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEFF]">
                {filteredEngineers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#6F7A70] font-medium">
                      {isRTL ? 'کوئی انجینئر نہیں ملا۔' : 'No engineers found matching your search.'}
                    </td>
                  </tr>
                ) : (
                  paginateItems(filteredEngineers, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((e) => (
                    <tr key={e.id} className="h-[44px] hover:bg-[#F0F3FF] transition align-middle">
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#111C2D]">{e.name}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#3F4941]">{e.pecNo}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#111C2D]">{e.assignedDivision} {e.assignedDistrict ? `(${e.assignedDistrict})` : ''}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#2563EB]">{e.assignedHousesCount}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#0F6B3E]">{e.completedVisits}</td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'} font-semibold text-[#0F6B3E]`}>{e.status}</td>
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
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] border-b border-[#0F6B3E] text-white shrink-0">
              <div>
                <h2 className="text-base font-bold text-white">
                  {isRTL ? 'یومیہ پیشرفت رپورٹ (DPR)' : 'Daily Progress Report (DPR) — Live Database Summary'}
                </h2>
                <p className="text-[11px] text-[#95E9B0]">
                  {new Date().toISOString().split('T')[0]} • {districtFilter === 'ALL' ? 'All Punjab' : districtFilter} • {dateRange === '7DAYS' ? 'Last 7 Days' : dateRange === '30DAYS' ? 'Last 30 Days' : dateRange === 'YTD' ? 'Year-to-Date' : 'All Time'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDprModalOpen(false)}
                className="p-1.5 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Clean KPI Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-md bg-[#F0F3FF] border border-[#BFC9BE]">
                  <span className="text-[#6F7A70] font-semibold uppercase text-[10px] block">{isRTL ? 'کل مکانات' : 'Total Houses'}</span>
                  <span className="text-xl font-bold text-[#111C2D]">{filteredHouses.length}</span>
                </div>
                <div className="p-3 rounded-md bg-[#F0F3FF] border border-[#95E9B0]">
                  <span className="text-[#00512C] font-semibold uppercase text-[10px] block">{isRTL ? 'مکمل مکانات' : 'Completed'}</span>
                  <span className="text-xl font-bold text-[#0F6B3E]">{filteredHouses.filter((h) => h.status === 'Completed').length}</span>
                </div>
                <div className="p-3 rounded-md bg-[#D7E3F9]/50 border border-[#D7E3F9]">
                  <span className="text-[#535F71] font-semibold uppercase text-[10px] block">{isRTL ? 'فیلڈ دورے' : 'Total Visits'}</span>
                  <span className="text-xl font-bold text-[#2563EB]">{filteredVisits.length}</span>
                </div>
                <div className="p-3 rounded-md bg-[#FFDAD6]/50 border border-[#BA1A1A]/35">
                  <span className="text-[#BA1A1A] font-semibold uppercase text-[10px] block">{isRTL ? 'کھلے سیفٹی مسائل' : 'Open Safety'}</span>
                  <span className="text-xl font-bold text-[#BA1A1A]">{filteredSafety.filter((s) => s.status === 'Open').length}</span>
                </div>
              </div>

              {/* Registered Houses Snapshot */}
              <div className="border border-[#BFC9BE] rounded-lg overflow-hidden">
                <div className="px-4 py-2 bg-[#00512C] text-white font-semibold text-xs">
                  {isRTL ? 'رجسٹرڈ مکانات کی فہرست' : 'Registered Houses Snapshot'} ({filteredHouses.length})
                </div>
                <div className="overflow-x-auto max-h-64">
                  <table className="w-full table-auto border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F0F3FF] border-b border-[#E8EEFF] text-[#3F4941] text-[11px] uppercase">
                        <th className="py-2 px-3 text-left whitespace-nowrap">House ID</th>
                        <th className="py-2 px-3 text-left whitespace-nowrap">Owner</th>
                        <th className="py-2 px-3 text-left whitespace-nowrap">District</th>
                        <th className="py-2 px-3 text-left whitespace-nowrap">Stage</th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">Progress</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8EEFF]">
                      {paginateItems(filteredHouses, dprPage, DEFAULT_PAGE_SIZE).paginatedItems.map((h) => (
                        <tr key={h.id} className="hover:bg-[#F0F3FF]">
                          <td className="py-2 px-3 whitespace-nowrap font-mono font-bold text-[#00512C]">{h.id}</td>
                          <td className="py-2 px-3 whitespace-nowrap font-semibold text-[#111C2D]">{h.ownerName}</td>
                          <td className="py-2 px-3 whitespace-nowrap text-[#3F4941]">{h.district}</td>
                          <td className="py-2 px-3 text-[#111C2D]">{h.stage}</td>
                          <td className="py-2 px-3 whitespace-nowrap text-right font-bold text-[#0F6B3E]">{h.progressPct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  totalItems={filteredHouses.length}
                  currentPage={paginateItems(filteredHouses, dprPage, DEFAULT_PAGE_SIZE).currentPage}
                  onPageChange={setDprPage}
                  isRTL={isRTL}
                  itemLabel="houses"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8EEFF]">
                <button
                  type="button"
                  onClick={() => setIsDprModalOpen(false)}
                  className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] text-xs font-semibold hover:bg-[#FBF9F8] cursor-pointer"
                >
                  {isRTL ? 'بند کریں' : 'Close'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadServerDprPdf}
                  className="px-4 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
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
