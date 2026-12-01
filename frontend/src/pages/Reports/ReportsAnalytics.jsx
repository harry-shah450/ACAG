import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { reportsApi } from '../../api/endpoints';
import { generateDprPdf, generateDomainPdf } from '../../utils/pdfGenerator';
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
  const { houses, safetyIssues, engineers, visits } = useDashboardData();

  const [reportDomain, setReportDomain] = useState('CONSTRUCTION'); // CONSTRUCTION | SAFETY | ENGINEERS
  const [dateRange, setDateRange] = useState('YTD');
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDprModalOpen, setIsDprModalOpen] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [downloadingDpr, setDownloadingDpr] = useState(false);

  const districtsList = Array.from(
    new Set([...ALL_PUNJAB_DISTRICTS, ...houses.map((h) => h.district).filter(Boolean)])
  ).sort();

  const triggerBlobDownload = (blobData, filename) => {
    const blob = new Blob([blobData]);
    const url = window.URL.createObjectURL(blob);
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
      triggerBlobDownload(
        res.data,
        `ACAG_District_Progress_${districtFilter === 'ALL' ? 'Punjab' : districtFilter}.xlsx`
      );
    } catch (err) {
      console.error('Excel download failed:', err);
      alert(isRTL ? 'ایکسل فائل ڈاؤن لوڈ نہیں ہو سکی' : 'Failed to download District Excel report from server.');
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
      triggerBlobDownload(res.data, `ACAG_DPR_${params.date}.pdf`);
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
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-orange-100 text-orange-800 uppercase tracking-wider">
              {isRTL ? 'اے سی اے جی سرکاری رپورٹس' : 'ACAG Official Analytics & Compliance'}
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight mt-1">
            {isRTL ? 'رپورٹس و اینالیٹکس سینٹر' : 'Reports & Analytics Center'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRTL
              ? 'ڈیٹا بیس سے براہ راست روزانہ پیشرفت رپورٹ (DPR PDF) اور ضلع وار ایکسل (.xlsx) ڈاؤن لوڈ کریں'
              : 'Generate and download Daily Progress Reports (PDF) and District-Wise Excel (.xlsx) exports directly from the Django database'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setIsDprModalOpen(true)}
            className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="h-4 w-4 text-orange-600" />
            <span>{isRTL ? 'ڈی پی آر پیش نظارہ' : 'Preview DPR (PDF)'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadServerDprPdf}
            disabled={downloadingDpr}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-4 w-4 text-emerald-400" />
            <span>{downloadingDpr ? 'Generating...' : (isRTL ? 'ڈی پی آر پی ڈی ایف ڈاؤن لوڈ' : 'Download DPR (PDF)')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadDistrictExcel}
            disabled={downloadingExcel}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-200" />
            <span>{downloadingExcel ? 'Exporting...' : (isRTL ? 'ضلع وار ایکسل (.xlsx)' : 'District Excel (.xlsx)')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportDomainPdf}
            className="px-4 py-2 bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 hover:from-orange-700 hover:to-amber-700 text-white text-xs font-extrabold rounded-xl shadow-md shadow-orange-500/25 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{isRTL ? 'موجودہ ٹیب پی ڈی ایف' : `Download ${reportDomain} PDF`}</span>
          </button>
        </div>
      </div>

      {/* Domain Navigation Tabs (Clean: Construction, Safety, Engineers only) */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-1 overflow-x-auto">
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
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 text-white shadow-md shadow-orange-500/20'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{domain.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className={`h-4 w-4 text-slate-400 absolute ${isRTL ? 'right-3' : 'left-3'} top-2.5`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'ریکارڈ تلاش کریں...' : `Search in ${reportDomain.toLowerCase()}...`}
            className={`w-full ${isRTL ? 'pr-9 pl-8 text-right' : 'pl-9 pr-8'} py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800 transition`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute ${isRTL ? 'left-2.5' : 'right-2.5'} top-2 text-slate-400 hover:text-slate-600 text-xs font-bold`}
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-end">
          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200 text-xs">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-[11px] font-bold text-slate-500">{isRTL ? 'مدت:' : 'Period:'}</span>
            {['7DAYS', '30DAYS', 'YTD', 'ALL'].map((r) => (
              <button
                key={r}
                onClick={() => setDateRange(r)}
                className={`px-2 py-0.5 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                  dateRange === r ? 'bg-slate-900 text-white font-black' : 'text-slate-600 hover:bg-slate-200/60'
                }`}
              >
                {r === '7DAYS' ? '7D' : r === '30DAYS' ? '30D' : r === 'YTD' ? 'YTD' : (isRTL ? 'تمام' : 'All')}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200 text-xs">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="bg-transparent border-none text-xs font-bold text-slate-700 focus:ring-0 cursor-pointer p-0"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase">{isRTL ? 'کل مکانات' : 'Total Houses Mapped'}</span>
              <div className="text-2xl font-black text-slate-900 mt-0.5">{houses.length}</div>
            </div>
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase">{isRTL ? 'تکمیل کی شرح' : 'Completion Rate'}</span>
              <div className="text-2xl font-black text-emerald-700 mt-0.5">{completedRate}%</div>
            </div>
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase">{isRTL ? 'زیر تعمیر' : 'Under Construction'}</span>
              <div className="text-2xl font-black text-blue-900 mt-0.5">
                {houses.filter((h) => h.status === 'Under Construction').length}
              </div>
            </div>
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase">{isRTL ? 'کھلے سیفٹی مسائل والے مکانات' : 'Sites with Safety Flags'}</span>
              <div className="text-2xl font-black text-rose-700 mt-0.5">
                {houses.filter((h) => h.safetyIssuesCount > 0).length}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto w-full min-w-0">
              <table className="w-full text-xs min-w-[700px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-extrabold uppercase">
                    <th className={`py-3 px-5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان نمبر' : 'House ID'}</th>
                    <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مالک کا نام' : 'Owner Name'}</th>
                    <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ضلع / ڈویژن' : 'District / Division'}</th>
                    <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'قسم' : 'Project Type'}</th>
                    <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'موجودہ مرحلہ' : 'Current Stage'}</th>
                    <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'پیش رفت %' : 'Progress %'}</th>
                    <th className={`py-3 px-5 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHouses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                        {isRTL ? 'کوئی مکان نہیں ملا۔' : 'No houses matching your filter criteria.'}
                      </td>
                    </tr>
                  ) : (
                    filteredHouses.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-5 font-mono font-black text-orange-700">{h.id}</td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">{h.ownerName}</td>
                        <td className="py-3.5 px-4 text-slate-700">{h.district}, {h.division}</td>
                        <td className="py-3.5 px-4 text-slate-600">{h.projectTypeLabel}</td>
                        <td className="py-3.5 px-4 font-bold text-slate-800">{h.stage}</td>
                        <td className="py-3.5 px-4 font-mono font-black text-emerald-700">{h.progressPct}%</td>
                        <td className={`py-3.5 px-5 ${isRTL ? 'text-left' : 'text-right'}`}>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-800 border">
                            {h.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DOMAIN 2: SAFETY REPORT */}
      {reportDomain === 'SAFETY' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full text-xs min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-extrabold uppercase">
                  <th className={`py-3 px-5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'واقعہ آئی ڈی' : 'Incident ID'}</th>
                  <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان آئی ڈی' : 'House ID'}</th>
                  <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'خرابی کی تفصیل' : 'Issue Type'}</th>
                  <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'شدت' : 'Severity'}</th>
                  <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'متعلقہ انجینئر' : 'Assigned Engineer'}</th>
                  <th className={`py-3 px-5 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSafety.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                      {isRTL ? 'کوئی سیفٹی مسئلہ نہیں ملا۔' : 'No safety incidents recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  filteredSafety.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-5 font-mono font-black text-slate-900">{s.id}</td>
                      <td className="py-3.5 px-4 font-mono text-orange-700">{s.houseId}</td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">{s.issueType}</td>
                      <td className="py-3.5 px-4 font-bold text-rose-700">{s.severity}</td>
                      <td className="py-3.5 px-4 text-slate-700">{s.assignedEngineer}</td>
                      <td className={`py-3.5 px-5 ${isRTL ? 'text-left' : 'text-right'} font-bold text-slate-800`}>{s.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DOMAIN 3: ENGINEER SCORECARDS REPORT */}
      {reportDomain === 'ENGINEERS' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full text-xs min-w-[750px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-extrabold uppercase">
                  <th className={`py-3 px-5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر کا نام' : 'Engineer Name'}</th>
                  <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'رجسٹریشن نمبر' : 'Reg No'}</th>
                  <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ڈویژن / ضلع' : 'Division / District'}</th>
                  <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تفویض مکانات' : 'Assigned Houses'}</th>
                  <th className={`py-3 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکمل دورے' : 'Completed Visits'}</th>
                  <th className={`py-3 px-5 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEngineers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                      {isRTL ? 'کوئی انجینئر نہیں ملا۔' : 'No engineers found matching your search.'}
                    </td>
                  </tr>
                ) : (
                  filteredEngineers.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-5 font-black text-slate-900">{e.name}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-600">{e.pecNo}</td>
                      <td className="py-3.5 px-4 font-bold text-slate-800">{e.assignedDivision} {e.assignedDistrict ? `(${e.assignedDistrict})` : ''}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-orange-700">{e.assignedHousesCount}</td>
                      <td className="py-3.5 px-4 font-mono font-black text-emerald-700">{e.completedVisits}</td>
                      <td className={`py-3.5 px-5 ${isRTL ? 'text-left' : 'text-right'} font-black text-emerald-700`}>{e.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: DAILY PROGRESS REPORT (DPR) PREVIEW */}
      {isDprModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl p-6 space-y-5 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  {isRTL ? 'یومیہ پیشرفت رپورٹ (DPR)' : 'Daily Progress Report (DPR) — Live Database Summary'}
                </h2>
                <p className="text-xs text-slate-500">
                  {new Date().toISOString().split('T')[0]} • {districtFilter === 'ALL' ? 'All Punjab' : districtFilter}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDprModalOpen(false)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Clean KPI Summary (Zero Active Artisans, Zero Loan cards) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 font-bold uppercase text-[10px] block">{isRTL ? 'کل مکانات' : 'Total Houses'}</span>
                <span className="text-xl font-black text-slate-900">{houses.length}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 font-bold uppercase text-[10px] block">{isRTL ? 'مکمل مکانات' : 'Completed'}</span>
                <span className="text-xl font-black text-emerald-700">{houses.filter((h) => h.status === 'Completed').length}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 font-bold uppercase text-[10px] block">{isRTL ? 'فیلڈ دورے' : 'Total Visits'}</span>
                <span className="text-xl font-black text-blue-800">{visits.length}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 font-bold uppercase text-[10px] block">{isRTL ? 'کھلے سیفٹی مسائل' : 'Open Safety'}</span>
                <span className="text-xl font-black text-rose-700">{safetyIssues.filter((s) => s.status === 'Open').length}</span>
              </div>
            </div>

            {/* Registered Houses Snapshot */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-black text-xs text-slate-800">
                {isRTL ? 'رجسٹرڈ مکانات کی فہرست' : 'Registered Houses Snapshot'} ({houses.length})
              </div>
              <div className="overflow-x-auto max-h-56">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50/50 border-b border-slate-100 text-slate-500">
                      <th className="py-2 px-3 text-left">House ID</th>
                      <th className="py-2 px-3 text-left">Owner</th>
                      <th className="py-2 px-3 text-left">District</th>
                      <th className="py-2 px-3 text-left">Stage</th>
                      <th className="py-2 px-3 text-right">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {houses.slice(0, 15).map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 px-3 font-mono font-bold text-orange-700">{h.id}</td>
                        <td className="py-2 px-3 font-semibold">{h.ownerName}</td>
                        <td className="py-2 px-3 text-slate-600">{h.district}</td>
                        <td className="py-2 px-3">{h.stage}</td>
                        <td className="py-2 px-3 text-right font-bold">{h.progressPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsDprModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                {isRTL ? 'بند کریں' : 'Close'}
              </button>
              <button
                type="button"
                onClick={handleDownloadServerDprPdf}
                className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Download className="h-4 w-4" />
                <span>{isRTL ? 'پی ڈی ایف ڈاؤن لوڈ کریں' : 'Download Official DPR PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
