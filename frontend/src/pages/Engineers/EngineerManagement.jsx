import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { DIVISION_DISTRICTS, PUNJAB_DIVISIONS } from '../../constants/acag';
import {
  HardHat,
  Building2,
  Plus,
  Search,
  Check,
  X,
  Award,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  MapPin,
  ClipboardCheck,
  GraduationCap,
  Eye,
  ShieldCheck,
} from 'lucide-react';

export const EngineerManagement = () => {
  const { isRTL } = useLanguage();
  const { engineers, houses, addEngineer, toggleEngineerStatus, assignEngineerToHouse } = useDashboardData();

  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('GRID');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 9;

  useEffect(() => {
    if (urlSearch !== undefined && urlSearch !== searchQuery) {
      setSearchQuery(urlSearch);
    }
  }, [urlSearch]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedFilter]);

  const [selectedEngineerForDetails, setSelectedEngineerForDetails] = useState(null);
  const [selectedEngineerForScorecard, setSelectedEngineerForScorecard] = useState(null);
  const [isAddEngineerModalOpen, setIsAddEngineerModalOpen] = useState(false);
  const [assignHousesModalEngineer, setAssignHousesModalEngineer] = useState(null);
  const [selectedHouseToAssign, setSelectedHouseToAssign] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const getNextSrNo = () => {
    if (engineers.length === 0) return 1;
    return Math.max(...engineers.map((e) => Number(e.srNo || e.id || 0))) + 1;
  };

  const initialEngineerForm = {
    sr_no: '',
    name: '',
    cnic: '',
    email: '',
    phone: '',
    degree_16: 'Civil Engineering',
    degree_18: '',
    division: 'Lahore',
    assigned_district: 'Lahore',
    is_active: true,
  };

  const [newEngineerForm, setNewEngineerForm] = useState(initialEngineerForm);

  const handleOpenAddEngineerModal = () => {
    setNewEngineerForm({
      ...initialEngineerForm,
      sr_no: getNextSrNo(),
    });
    setIsAddEngineerModalOpen(true);
  };

  const handleAddEngineerSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await addEngineer({
        sr_no: Number(newEngineerForm.sr_no) || getNextSrNo(),
        name: newEngineerForm.name,
        cnic: newEngineerForm.cnic,
        email: newEngineerForm.email,
        phone: newEngineerForm.phone,
        degree_16: newEngineerForm.degree_16,
        degree_18: newEngineerForm.degree_18,
        division: newEngineerForm.division,
        assigned_district: newEngineerForm.assigned_district || newEngineerForm.division,
        is_active: newEngineerForm.is_active !== false,
      });
      setIsAddEngineerModalOpen(false);
      setNewEngineerForm(initialEngineerForm);
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to register engineer');
    } finally {
      setSubmitting(false);
    }
  };

  const totalEngineers = engineers.length;
  const activeEngineers = engineers.filter((e) => e.status === 'Active').length;
  const totalAssignedHouses = engineers.reduce((acc, e) => acc + (e.assignedHousesCount || 0), 0);
  const totalCompletedVisits = engineers.reduce((acc, e) => acc + (e.completedVisits || 0), 0);

  const filteredEngineers = engineers.filter((e) => {
    if (selectedFilter === 'ACTIVE' && e.status !== 'Active') return false;
    if (selectedFilter !== 'ALL' && selectedFilter !== 'ACTIVE') {
      const divMatch = (e.assignedDivision || '').toLowerCase() === selectedFilter.toLowerCase();
      const distMatch = (e.assignedDistrict || '').toLowerCase().includes(selectedFilter.toLowerCase());
      if (!divMatch && !distMatch) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        (e.name || '').toLowerCase().includes(q) ||
        (e.pecNo || '').toLowerCase().includes(q) ||
        (e.assignedDivision || '').toLowerCase().includes(q) ||
        (e.assignedDistrict || '').toLowerCase().includes(q) ||
        (e.contact || '').toLowerCase().includes(q) ||
        (e.email || '').toLowerCase().includes(q) ||
        (e.degree16 || '').toLowerCase().includes(q) ||
        (e.degree18 || '').toLowerCase().includes(q) ||
        (e.cnic || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalPages = Math.ceil(filteredEngineers.length / ITEMS_PER_PAGE) || 1;
  const safeCurrentPage = Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
  const paginatedEngineers = filteredEngineers.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else if (safeCurrentPage <= 3) {
      pages.push(1, 2, 3, 4, '...', totalPages);
    } else if (safeCurrentPage >= totalPages - 2) {
      pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    } else {
      pages.push(1, '...', safeCurrentPage - 1, safeCurrentPage, safeCurrentPage + 1, '...', totalPages);
    }
    return pages;
  };

  const handleAssignHouseSubmit = async (e) => {
    e.preventDefault();
    if (assignHousesModalEngineer && selectedHouseToAssign) {
      await assignEngineerToHouse(selectedHouseToAssign, assignHousesModalEngineer.id);
      setAssignHousesModalEngineer(null);
      setSelectedHouseToAssign('');
    }
  };

  const getInitials = (name) => {
    const clean = (name || 'EN').replace(/^Engr\.\s*/i, '').trim();
    return clean.split(' ').slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || 'EN';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
              {isRTL ? 'فیلڈ انجینئرز اور انسپکٹرز' : 'Field Engineers & Inspectors'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-orange-100 text-orange-800">
              {isRTL ? 'تمام 10 ڈویژنز' : 'All 10 Divisions'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRTL
              ? 'پنجاب بھر میں رجسٹرڈ فیلڈ انجینئرز، مکانات کی تفویض اور مکمل شدہ معائنے دیکھیں'
              : 'Monitor registered field officers across all 10 Punjab divisions, house allocations, and verified site inspections'}
          </p>
        </div>

        <button
          onClick={handleOpenAddEngineerModal}
          className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 hover:from-orange-700 hover:to-amber-700 text-white text-xs font-extrabold shadow-md shadow-orange-500/25 flex items-center gap-2 transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{isRTL ? 'نیا انجینئر رجسٹر کریں' : 'Register New Engineer'}</span>
        </button>
      </div>

      {/* 3 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-purple-50 text-purple-700 border border-purple-100 flex items-center justify-center font-black shrink-0 shadow-xs">
            <HardHat className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              {isRTL ? 'کل فیلڈ عملہ' : 'Total Field Staff'}
            </span>
            <span className="text-2xl font-black text-slate-900 block font-mono">
              {totalEngineers} {isRTL ? 'افسران' : 'Officers'}
            </span>
            <span className="text-[10px] text-emerald-600 font-bold">
              {activeEngineers} {isRTL ? 'فعال افسران' : 'Currently Active'}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-blue-50 text-blue-700 border border-blue-100 flex items-center justify-center font-black shrink-0 shadow-xs">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              {isRTL ? 'تفویض کردہ مکانات' : 'Assigned Houses'}
            </span>
            <span className="text-2xl font-black text-blue-950 block font-mono">
              {totalAssignedHouses} {isRTL ? 'سائٹس' : 'Sites'}
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              {isRTL ? 'نگرانی کے تحت' : 'Under active supervision'}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center font-black shrink-0 shadow-xs">
            <ClipboardCheck className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              {isRTL ? 'مکمل معائنے' : 'Completed Visits'}
            </span>
            <span className="text-2xl font-black text-emerald-800 block font-mono">
              {totalCompletedVisits} {isRTL ? 'دورے' : 'Visits'}
            </span>
            <span className="text-[10px] text-emerald-700 font-bold">
              {isRTL ? 'ڈیٹا بیس ریکارڈز' : 'Recorded in Database'}
            </span>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-3.5 rounded-3xl border border-slate-200/80 shadow-2xs space-y-3 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
        <div className="relative w-full lg:w-72 xl:w-80 shrink-0">
          <Search className={`h-4 w-4 text-slate-400 absolute ${isRTL ? 'right-3.5' : 'left-3.5'} top-3 pointer-events-none`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'نام، ڈویژن، ضلع یا شناختی کارڈ تلاش کریں...' : 'Search name, ID, division, district, CNIC...'}
            className={`w-full ${isRTL ? 'pr-10 pl-9 text-right' : 'pl-10 pr-9'} py-2 text-xs bg-slate-50/80 border border-slate-200/90 rounded-2xl focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600 text-slate-800 font-medium placeholder:text-slate-400 transition`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute ${isRTL ? 'left-3' : 'right-3'} top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded-lg hover:bg-slate-100 transition cursor-pointer`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-2.5 overflow-x-auto pb-1 lg:pb-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setSelectedFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                selectedFilter === 'ALL' ? 'bg-slate-900 text-white font-black' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {isRTL ? 'تمام' : 'All'}
            </button>
            <button
              onClick={() => setSelectedFilter('ACTIVE')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                selectedFilter === 'ACTIVE' ? 'bg-slate-900 text-white font-black' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {isRTL ? 'فعال' : 'Active'}
            </button>
            <select
              value={['ALL', 'ACTIVE'].includes(selectedFilter) ? '' : selectedFilter}
              onChange={(e) => setSelectedFilter(e.target.value || 'ALL')}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
            >
              <option value="">{isRTL ? 'ڈویژن منتخب کریں (تمام 10)' : 'Filter Division (All 10)'}</option>
              {PUNJAB_DIVISIONS.map((div) => (
                <option key={div} value={div}>{div}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center bg-slate-100/90 p-1 rounded-2xl border border-slate-200/60 shrink-0">
            <button
              onClick={() => setViewMode('GRID')}
              className={`p-1.5 rounded-xl transition cursor-pointer ${viewMode === 'GRID' ? 'bg-white text-orange-700 shadow-xs font-bold' : 'text-slate-500'}`}
              title="Card Grid View"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('TABLE')}
              className={`p-1.5 rounded-xl transition cursor-pointer ${viewMode === 'TABLE' ? 'bg-white text-orange-700 shadow-xs font-bold' : 'text-slate-500'}`}
              title="Table View"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* GRID VIEW */}
      {viewMode === 'GRID' && filteredEngineers.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {paginatedEngineers.map((eng) => (
            <div
              key={eng.id}
              className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-orange-200 transition duration-200 flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative h-12 w-12 rounded-2xl bg-gradient-to-br from-orange-600 to-amber-600 text-white font-black text-sm flex items-center justify-center ring-2 ring-orange-200 shrink-0">
                      {getInitials(eng.name)}
                      <span
                        className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-white ${
                          eng.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 leading-tight">{eng.name}</h3>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="inline-block text-[10.5px] font-mono font-extrabold text-orange-700 bg-orange-50 px-2 py-0.2 rounded-md border border-orange-200/60">
                          {eng.pecNo}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-400">#{eng.srNo}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedEngineerForDetails(eng)}
                    className="p-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200/80 transition cursor-pointer"
                    title={isRTL ? 'تفصیل دیکھیں' : 'View Engineer Details'}
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span className="flex items-center gap-1 font-bold text-slate-800">
                    <MapPin className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                    <span>{eng.assignedDivision}{eng.assignedDistrict && eng.assignedDistrict !== eng.assignedDivision ? ` • ${eng.assignedDistrict}` : ''}</span>
                  </span>
                  <span className="font-mono text-slate-500">{eng.contact || '—'}</span>
                </div>
                {eng.degree16 && (
                  <div className="mt-1 flex items-center gap-1 text-[10.5px] text-slate-500">
                    <GraduationCap className="h-3 w-3 text-orange-500 shrink-0" />
                    <span className="truncate">{eng.degree16}{eng.degree18 ? ` (${eng.degree18})` : ''}</span>
                  </div>
                )}
              </div>

              {/* 2 Real Metric Blocks */}
              <div className="grid grid-cols-2 gap-2 text-center text-xs">
                <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold block">{isRTL ? 'تفویض مکانات' : 'Assigned Houses'}</span>
                  <span className="font-mono font-black text-slate-900 text-sm">{eng.assignedHousesCount}</span>
                </div>
                <div className="p-2.5 rounded-2xl bg-emerald-50/50 border border-emerald-100">
                  <span className="text-[10px] text-emerald-800 font-bold block">{isRTL ? 'مکمل دورے' : 'Completed Visits'}</span>
                  <span className="font-mono font-black text-emerald-900 text-sm">{eng.completedVisits}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  {isRTL ? 'تفویض شدہ سائٹس' : 'Active Site Allocations'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {eng.assignedHouses?.length > 0 ? (
                    eng.assignedHouses.map((houseId) => (
                      <span
                        key={houseId}
                        className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200"
                      >
                        {houseId}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">
                      {isRTL ? 'کوئی مکان تفویض نہیں' : 'No houses currently assigned'}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  onClick={() => setSelectedEngineerForDetails(eng)}
                  className="flex-1 py-2 px-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{isRTL ? 'تفصیل' : 'Details'}</span>
                </button>

                <button
                  onClick={() => setSelectedEngineerForScorecard(eng)}
                  className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Award className="h-3.5 w-3.5 text-amber-400" />
                  <span>{isRTL ? 'کارکردگی' : 'Scorecard'}</span>
                </button>

                <button
                  onClick={() => {
                    setAssignHousesModalEngineer(eng);
                    setSelectedHouseToAssign(houses[0]?.id || '');
                  }}
                  className="py-2 px-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 text-xs font-extrabold border border-orange-200 transition cursor-pointer"
                >
                  + {isRTL ? 'مکان' : 'House'}
                </button>

                <button
                  onClick={() => toggleEngineerStatus(eng.id)}
                  className={`p-2 rounded-xl border transition cursor-pointer ${
                    eng.status === 'Active'
                      ? 'border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                      : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                  }`}
                  title={eng.status === 'Active' ? 'Deactivate' : 'Activate'}
                >
                  {eng.status === 'Active' ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TABLE VIEW */}
      {viewMode === 'TABLE' && filteredEngineers.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full text-xs min-w-[850px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-extrabold uppercase tracking-wider">
                  <th className="py-4 px-4 whitespace-nowrap text-center">#</th>
                  <th className={`py-4 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر کی تفصیل' : 'Engineer Details'}</th>
                  <th className={`py-4 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'اہلیت و رجسٹریشن' : 'ID & Qualification'}</th>
                  <th className={`py-4 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ڈویژن و ضلع' : 'Division & District'}</th>
                  <th className={`py-4 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تفویض مکانات' : 'Assigned Houses'}</th>
                  <th className={`py-4 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکمل دورے' : 'Completed Visits'}</th>
                  <th className={`py-4 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                  <th className={`py-4 px-5 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائیاں' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedEngineers.map((eng) => (
                  <tr key={eng.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-4 px-4 whitespace-nowrap text-center font-mono font-bold text-slate-400">#{eng.srNo}</td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-xl bg-orange-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                          {getInitials(eng.name)}
                        </div>
                        <div>
                          <div onClick={() => setSelectedEngineerForDetails(eng)} className="font-black text-slate-900 text-sm hover:text-orange-600 transition cursor-pointer">
                            {eng.name}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">{eng.contact || '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="font-mono font-extrabold text-orange-800 bg-orange-50 px-2.5 py-1 rounded-lg border border-orange-200/70 block w-fit">
                        {eng.pecNo}
                      </span>
                      <span className="text-[10.5px] text-slate-500 block mt-1 truncate max-w-xs">{eng.degree16}</span>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap font-bold text-slate-800">
                      {eng.assignedDivision}{eng.assignedDistrict && eng.assignedDistrict !== eng.assignedDivision ? ` • ${eng.assignedDistrict}` : ''}
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="font-mono font-black text-slate-900">{eng.assignedHousesCount} Houses</span>
                      <div className="text-[10px] text-slate-400">{eng.assignedHouses?.join(', ') || 'None'}</div>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="font-mono font-black text-emerald-700 text-sm">{eng.completedVisits}</span>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                        eng.status === 'Active' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}>
                        {eng.status}
                      </span>
                    </td>
                    <td className={`py-4 px-5 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                      <div className={`flex items-center ${isRTL ? 'justify-start' : 'justify-end'} gap-2`}>
                        <button
                          onClick={() => setSelectedEngineerForDetails(eng)}
                          className="px-2.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                        >
                          {isRTL ? 'تفصیل' : 'Details'}
                        </button>
                        <button
                          onClick={() => {
                            setAssignHousesModalEngineer(eng);
                            setSelectedHouseToAssign(houses[0]?.id || '');
                          }}
                          className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 text-xs font-bold rounded-xl transition cursor-pointer"
                        >
                          + {isRTL ? 'مکان' : 'House'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PAGINATION BAR */}
      {filteredEngineers.length > 0 ? (
        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-500 font-medium">
            {isRTL ? 'کل انجینئرز:' : 'Showing'} <span className="font-black text-slate-900">{startIndex + 1}</span> –{' '}
            <span className="font-black text-slate-900">{Math.min(startIndex + ITEMS_PER_PAGE, filteredEngineers.length)}</span> /{' '}
            <span className="font-black text-slate-900">{filteredEngineers.length}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={safeCurrentPage === 1}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer flex items-center gap-1"
            >
              <ChevronLeft className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
              <span>{isRTL ? 'پچھلا' : 'Previous'}</span>
            </button>

            <div className="flex items-center gap-1">
              {getPageNumbers().map((page, idx) =>
                page === '...' ? (
                  <span key={`e-${idx}`} className="px-2 py-1 text-slate-400 text-xs font-bold">...</span>
                ) : (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`min-w-8 h-8 px-2 rounded-xl text-xs font-black transition cursor-pointer ${
                      safeCurrentPage === page ? 'bg-orange-600 text-white' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {page}
                  </button>
                )
              )}
            </div>

            <button
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={safeCurrentPage === totalPages}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer flex items-center gap-1"
            >
              <span>{isRTL ? 'اگلا' : 'Next'}</span>
              <ChevronRight className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-2xs space-y-3">
          <HardHat className="h-10 w-10 text-orange-500 mx-auto" />
          <h3 className="text-base font-black text-slate-900">{isRTL ? 'کوئی انجینئر نہیں ملا' : 'No Engineers Found'}</h3>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedFilter('ALL');
            }}
            className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            {isRTL ? 'فلٹر صاف کریں' : 'Clear Filters'}
          </button>
        </div>
      )}

      {/* MODAL: ENGINEER DETAILS */}
      {selectedEngineerForDetails && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-hidden">
          <div className="relative bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-4 p-5 md:p-6 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-orange-600 to-amber-600 text-white font-black text-lg flex items-center justify-center ring-4 ring-orange-100 shrink-0">
                  {getInitials(selectedEngineerForDetails.name)}
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">{selectedEngineerForDetails.name}</h3>
                  <div className="flex items-center gap-2 mt-1 text-xs">
                    <span className="font-mono font-extrabold text-orange-800 bg-orange-50 px-2.5 py-0.5 rounded-lg border border-orange-200/70">
                      {selectedEngineerForDetails.pecNo}
                    </span>
                    <span className="font-mono text-slate-500">Sr #{selectedEngineerForDetails.srNo}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedEngineerForDetails(null)} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 md:p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-orange-50/50 border border-orange-100 space-y-2">
                  <div className="font-black text-orange-950 uppercase tracking-wider flex items-center gap-2">
                    <GraduationCap className="h-4 w-4 text-orange-600" />
                    <span>{isRTL ? 'تعلیمی قابلیت' : 'Qualifications'}</span>
                  </div>
                  <div><strong>16-Year:</strong> {selectedEngineerForDetails.degree16 || '—'}</div>
                  <div><strong>18-Year:</strong> {selectedEngineerForDetails.degree18 || '—'}</div>
                </div>

                <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-2">
                  <div className="font-black text-blue-950 uppercase tracking-wider flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-blue-600" />
                    <span>{isRTL ? 'انتظامی تعیناتی' : 'Jurisdiction'}</span>
                  </div>
                  <div><strong>Division:</strong> {selectedEngineerForDetails.assignedDivision}</div>
                  <div><strong>District:</strong> {selectedEngineerForDetails.assignedDistrict || selectedEngineerForDetails.assignedDivision}</div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-slate-700" />
                    <span>{isRTL ? 'شناخت اور رابطہ' : 'Identity & Contact'}</span>
                  </div>
                  <div><strong>CNIC:</strong> {selectedEngineerForDetails.cnic || '—'}</div>
                  <div><strong>Email:</strong> {selectedEngineerForDetails.email || '—'}</div>
                  <div><strong>Phone:</strong> {selectedEngineerForDetails.contact || '—'}</div>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100 space-y-2">
                  <div className="font-black text-emerald-950 uppercase tracking-wider flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-emerald-700" />
                    <span>{isRTL ? 'کارکردگی' : 'Operations Summary'}</span>
                  </div>
                  <div><strong>Assigned Sites:</strong> {selectedEngineerForDetails.assignedHousesCount} Houses</div>
                  <div><strong>Completed Visits:</strong> {selectedEngineerForDetails.completedVisits} Visits</div>
                  <div><strong>Scheduled Visits:</strong> {selectedEngineerForDetails.pendingVisits} Pending</div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setSelectedEngineerForDetails(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                {isRTL ? 'بند کریں' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SCORECARD */}
      {selectedEngineerForScorecard && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900">{selectedEngineerForScorecard.name}</h3>
                <div className="text-xs text-orange-700 font-mono font-bold">{selectedEngineerForScorecard.pecNo}</div>
              </div>
              <button onClick={() => setSelectedEngineerForScorecard(null)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <span className="text-slate-400 block font-bold text-[10px]">Houses</span>
                <span className="text-lg font-black text-slate-900">{selectedEngineerForScorecard.assignedHousesCount}</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200">
                <span className="text-emerald-700 block font-bold text-[10px]">Completed</span>
                <span className="text-lg font-black text-emerald-900">{selectedEngineerForScorecard.completedVisits}</span>
              </div>
              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200">
                <span className="text-amber-700 block font-bold text-[10px]">Scheduled</span>
                <span className="text-lg font-black text-amber-900">{selectedEngineerForScorecard.pendingVisits}</span>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setSelectedEngineerForScorecard(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                {isRTL ? 'بند کریں' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD ENGINEER (ALL 10 DIVISIONS + 41 DISTRICTS) */}
      {isAddEngineerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">
                {isRTL ? 'نیا فیلڈ انجینئر رجسٹر کریں' : 'Register New Field Engineer'}
              </h3>
              <button onClick={() => setIsAddEngineerModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddEngineerSubmit} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">{isRTL ? 'نام' : 'Full Name'} *</label>
                  <input
                    type="text"
                    value={newEngineerForm.name}
                    onChange={(e) => setNewEngineerForm({ ...newEngineerForm, name: e.target.value })}
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">{isRTL ? 'شناختی کارڈ' : 'CNIC'} *</label>
                  <input
                    type="text"
                    value={newEngineerForm.cnic}
                    onChange={(e) => setNewEngineerForm({ ...newEngineerForm, cnic: e.target.value })}
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">{isRTL ? 'فون' : 'Phone'} *</label>
                  <input
                    type="text"
                    value={newEngineerForm.phone}
                    onChange={(e) => setNewEngineerForm({ ...newEngineerForm, phone: e.target.value })}
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">{isRTL ? 'ای میل' : 'Email'}</label>
                  <input
                    type="email"
                    value={newEngineerForm.email}
                    onChange={(e) => setNewEngineerForm({ ...newEngineerForm, email: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">{isRTL ? '16 سالہ ڈگری' : '16-Year Degree'} *</label>
                  <input
                    type="text"
                    value={newEngineerForm.degree_16}
                    onChange={(e) => setNewEngineerForm({ ...newEngineerForm, degree_16: e.target.value })}
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">{isRTL ? '18 سالہ ڈگری' : '18-Year Degree'}</label>
                  <input
                    type="text"
                    value={newEngineerForm.degree_18}
                    onChange={(e) => setNewEngineerForm({ ...newEngineerForm, degree_18: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">{isRTL ? 'ڈویژن (تمام 10)' : 'Administrative Division (All 10)'}</label>
                  <select
                    value={newEngineerForm.division}
                    onChange={(e) => {
                      const div = e.target.value;
                      const defaultDist = DIVISION_DISTRICTS[div]?.[0] || div;
                      setNewEngineerForm({
                        ...newEngineerForm,
                        division: div,
                        assigned_district: defaultDist,
                      });
                    }}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  >
                    {PUNJAB_DIVISIONS.map((div) => (
                      <option key={div} value={div}>{div}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">{isRTL ? 'متعلقہ ضلع' : 'Assigned District'}</label>
                  <select
                    value={newEngineerForm.assigned_district}
                    onChange={(e) => setNewEngineerForm({ ...newEngineerForm, assigned_district: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  >
                    {(DIVISION_DISTRICTS[newEngineerForm.division] || []).map((dist) => (
                      <option key={dist} value={dist}>{dist}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddEngineerModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : (isRTL ? 'انجینئر محفوظ کریں' : 'Register Engineer')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN HOUSE */}
      {assignHousesModalEngineer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                {isRTL ? `مکان تفویض کریں: ${assignHousesModalEngineer.name}` : `Assign House to ${assignHousesModalEngineer.name}`}
              </h3>
              <button onClick={() => setAssignHousesModalEngineer(null)} className="p-1.5 rounded-lg text-slate-400 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAssignHouseSubmit} className="space-y-4 text-xs">
              <select
                value={selectedHouseToAssign}
                onChange={(e) => setSelectedHouseToAssign(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              >
                {houses.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.id} — {h.ownerName} ({h.district})
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAssignHousesModalEngineer(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
                  {isRTL ? 'منسوخ کریں' : 'Cancel'}
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 text-white font-extrabold cursor-pointer">
                  {isRTL ? 'تفویض کریں' : 'Assign Site'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
