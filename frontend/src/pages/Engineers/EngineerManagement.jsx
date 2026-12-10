import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { usersApi } from '../../api/endpoints';
import { formatPakPhoneInput, isValidPakPhone, PAK_PHONE_ERROR } from '../../utils/phone';
import {
  DIVISION_DISTRICTS,
  ENGINEER_16_YEAR_DEGREES,
  ENGINEER_18_YEAR_DEGREES,
  PUNJAB_DIVISIONS,
} from '../../constants/acag';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
import { BilingualLabel, BilingualTitle } from '../../components/common/BilingualLabel';
import {
  HardHat,
  Building2,
  Plus,
  Search,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  MapPin,
  ClipboardCheck,
  GraduationCap,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Trash2,
  Pencil,
} from 'lucide-react';

export const EngineerManagement = () => {
  const { isAdmin } = useAuth();
  const { isRTL } = useLanguage();
  const { engineers, addEngineer, updateEngineer, toggleEngineerStatus, deleteEngineer } = useDashboardData();

  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('GRID');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = DEFAULT_PAGE_SIZE;

  useEffect(() => {
    if (urlSearch !== undefined && urlSearch !== searchQuery) {
      setSearchQuery(urlSearch);
    }
  }, [urlSearch]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedFilter]);

  const [selectedEngineerForDetails, setSelectedEngineerForDetails] = useState(null);
  const [confirmDeleteEngineer, setConfirmDeleteEngineer] = useState(null);
  const [deletingEngineer, setDeletingEngineer] = useState(false);
  const [isAddEngineerModalOpen, setIsAddEngineerModalOpen] = useState(false);
  const [editingEngineer, setEditingEngineer] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showEngineerPassword, setShowEngineerPassword] = useState(false);
  const [showEngineerConfirmPassword, setShowEngineerConfirmPassword] = useState(false);
  const [engEmailStatus, setEngEmailStatus] = useState({
    checking: false,
    checked: false,
    available: true,
    message: '',
  });

  const getNextSrNo = () => {
    if (engineers.length === 0) return 1;
    return Math.max(...engineers.map((e) => Number(e.srNo || e.id || 0))) + 1;
  };

  const initialEngineerForm = {
    sr_no: '',
    name: '',
    cnic: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    degree_16: 'Civil Engineering',
    degree_18: '',
    division: 'Lahore',
    assigned_district: 'Lahore',
    is_active: true,
  };

  const [newEngineerForm, setNewEngineerForm] = useState(initialEngineerForm);
  const [engineerFormErrors, setEngineerFormErrors] = useState({});

  useEffect(() => {
    if (!isAddEngineerModalOpen) return undefined;
    const rawEmail = (newEngineerForm.email || '').trim().toLowerCase();
    const editingOwnEmail = editingEngineer
      ? (editingEngineer.email || '').trim().toLowerCase()
      : '';
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || (editingEngineer && rawEmail === editingOwnEmail)) {
      setEngEmailStatus({ checking: false, checked: false, available: true, message: '' });
      return undefined;
    }

    const localEngMatch = engineers.some(
      (eng) => eng.id !== editingEngineer?.id && (eng.email || '').trim().toLowerCase() === rawEmail
    );
    if (localEngMatch) {
      setEngEmailStatus({ checking: false, checked: true, available: false, message: 'This email is already taken.' });
      return undefined;
    }

    let cancelled = false;
    setEngEmailStatus({ checking: true, checked: false, available: true, message: '' });
    const timer = setTimeout(async () => {
      try {
        const res = await usersApi.checkAvailability({ email: rawEmail });
        if (cancelled) return;
        const info = res?.data?.email;
        if (info?.checked) {
          setEngEmailStatus({
            checking: false,
            checked: true,
            available: info.available,
            message: info.message,
          });
        } else {
          setEngEmailStatus({ checking: false, checked: false, available: true, message: '' });
        }
      } catch {
        if (!cancelled) {
          setEngEmailStatus({ checking: false, checked: false, available: true, message: '' });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAddEngineerModalOpen, editingEngineer, newEngineerForm.email, engineers]);

  const handleOpenAddEngineerModal = () => {
    setEditingEngineer(null);
    setNewEngineerForm({
      ...initialEngineerForm,
      sr_no: getNextSrNo(),
    });
    setEngineerFormErrors({});
    setShowEngineerPassword(false);
    setShowEngineerConfirmPassword(false);
    setEngEmailStatus({ checking: false, checked: false, available: true, message: '' });
    setIsAddEngineerModalOpen(true);
  };

  const handleOpenEditEngineerModal = (eng) => {
    const matchedDivision = PUNJAB_DIVISIONS.includes(eng.assignedDivision)
      ? eng.assignedDivision
      : (PUNJAB_DIVISIONS[0] || 'Lahore');
    setEditingEngineer(eng);
    setNewEngineerForm({
      sr_no: eng.srNo || '',
      name: eng.rawName || (eng.name || '').replace(/^Engr\.\s*/i, '').trim(),
      cnic: eng.cnic || '',
      email: eng.email || '',
      password: '',
      confirmPassword: '',
      phone: formatPakPhoneInput(eng.phone || eng.contact || ''),
      degree_16: eng.degree16 || 'Civil Engineering',
      degree_18: eng.degree18 || '',
      division: matchedDivision,
      assigned_district: eng.assignedDistrict || DIVISION_DISTRICTS[matchedDivision]?.[0] || matchedDivision,
      is_active: eng.isActive !== false,
    });
    setEngineerFormErrors({});
    setShowEngineerPassword(false);
    setShowEngineerConfirmPassword(false);
    setEngEmailStatus({ checking: false, checked: false, available: true, message: '' });
    setIsAddEngineerModalOpen(true);
  };

  const handleEngineerCnicChange = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 13);
    let formatted = digits;
    if (digits.length > 5 && digits.length <= 12) {
      formatted = `${digits.slice(0, 5)}-${digits.slice(5)}`;
    } else if (digits.length > 12) {
      formatted = `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12, 13)}`;
    }
    setNewEngineerForm((prev) => ({ ...prev, cnic: formatted }));
    if (engineerFormErrors.cnic) setEngineerFormErrors((prev) => ({ ...prev, cnic: '' }));
  };

  const validateEngineerForm = () => {
    const errors = {};
    if (!newEngineerForm.name?.trim()) errors.name = 'Full Name (*) is required.';
    const rawCnic = (newEngineerForm.cnic || '').replace(/\D/g, '');
    if (rawCnic.length !== 13) errors.cnic = 'CNIC (*) must be 13 digits (XXXXX-XXXXXXX-X).';
    if (!isValidPakPhone(newEngineerForm.phone)) {
      errors.phone = PAK_PHONE_ERROR;
    }
    const cleanEmail = (newEngineerForm.email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanEmail)) {
      errors.email = 'Valid deliverable Email (*) is required (e.g. name@gmail.com) for Email OTP login.';
    } else if (!engEmailStatus.available) {
      errors.email = engEmailStatus.message || 'This email is already taken.';
    }
    const pwd = newEngineerForm.password || '';
    const confirmPwd = newEngineerForm.confirmPassword || '';
    if (!editingEngineer || pwd || confirmPwd) {
      if (pwd.length < 8 || !/[A-Z]/.test(pwd) || !/\d/.test(pwd) || !/[^A-Za-z0-9]/.test(pwd)) {
        errors.password = editingEngineer
          ? 'New Password must be 8+ chars with 1 uppercase, 1 digit, and 1 special character.'
          : 'Password (*) must be 8+ chars with 1 uppercase, 1 digit, and 1 special character.';
      }
      if (confirmPwd !== pwd) {
        errors.confirmPassword = 'Confirm Password must match Password.';
      }
    }
    if (!newEngineerForm.degree_16?.trim()) errors.degree_16 = '16-Year Degree (*) is required.';
    if (!newEngineerForm.division?.trim()) errors.division = 'Administrative Division (*) is required.';
    if (!newEngineerForm.assigned_district?.trim()) errors.assigned_district = 'Assigned District (*) is required.';
    return errors;
  };

  const handleAddEngineerSubmit = async (e) => {
    e.preventDefault();
    const errors = validateEngineerForm();
    if (Object.keys(errors).length > 0) {
      setEngineerFormErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        sr_no: Number(newEngineerForm.sr_no) || getNextSrNo(),
        name: newEngineerForm.name.trim(),
        cnic: newEngineerForm.cnic.trim(),
        email: newEngineerForm.email.trim().toLowerCase(),
        phone: newEngineerForm.phone.trim(),
        degree_16: newEngineerForm.degree_16.trim(),
        degree_18: newEngineerForm.degree_18?.trim() || '',
        division: newEngineerForm.division,
        assigned_district: newEngineerForm.assigned_district || newEngineerForm.division,
        is_active: newEngineerForm.is_active !== false,
      };
      if (newEngineerForm.password) {
        payload.password = newEngineerForm.password;
        payload.confirmPassword = newEngineerForm.confirmPassword;
      }
      if (editingEngineer) {
        await updateEngineer(editingEngineer.id, payload);
      } else {
        await addEngineer(payload);
      }
      setIsAddEngineerModalOpen(false);
      setEditingEngineer(null);
      setNewEngineerForm(initialEngineerForm);
      setShowEngineerPassword(false);
      setShowEngineerConfirmPassword(false);
      setEngEmailStatus({ checking: false, checked: false, available: true, message: '' });
      setEngineerFormErrors({});
    } catch (err) {
      const details = err?.response?.data?.details;
      const msg = details
        ? JSON.stringify(details)
        : (err?.response?.data?.message || (editingEngineer ? 'Failed to update engineer' : 'Failed to register engineer'));
      setEngineerFormErrors({ submit: msg });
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

  const {
    paginatedItems: paginatedEngineers,
    currentPage: safeCurrentPage,
  } = paginateItems(filteredEngineers, currentPage, ITEMS_PER_PAGE);

  const getInitials = (name) => {
    const clean = (name || 'EN').replace(/^Engr\.\s*/i, '').trim();
    return clean.split(' ').slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || 'EN';
  };

  return (
    <div className="space-y-4">
      {/* Executive Header Strip */}
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-white tracking-tight">
              {isRTL ? 'فیلڈ انجینئرز اور انسپکٹرز' : 'Field Engineers & Inspectors'}
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0F6B3E] text-[#F0F3FF] border border-white/20 uppercase tracking-wider">
              {isRTL ? 'تمام 10 ڈویژنز' : 'All 10 Divisions'}
            </span>
          </div>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {isRTL
              ? 'پنجاب بھر میں رجسٹرڈ فیلڈ انجینئرز، مکانات کی تفویض اور مکمل شدہ معائنے دیکھیں'
              : 'Monitor registered field officers across all 10 Punjab divisions, house allocations, and verified site inspections'}
          </p>
        </div>

        <button
          onClick={handleOpenAddEngineerModal}
          className="px-3.5 py-1.5 rounded-md bg-white hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{isRTL ? 'نیا انجینئر رجسٹر کریں' : 'Register New Engineer'}</span>
        </button>
      </div>

      {/* 3 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-[8px] p-4 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-md bg-[#F0F3FF] text-[#00512C] border border-[#95E9B0] flex items-center justify-center shrink-0">
            <HardHat className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
              {isRTL ? 'کل فیلڈ عملہ' : 'Total Field Staff'}
            </span>
            <span className="text-xl font-bold text-[#111C2D] block font-mono">
              {totalEngineers} {isRTL ? 'افسران' : 'Officers'}
            </span>
            <span className="text-[11px] text-[#0F6B3E] font-semibold">
              {activeEngineers} {isRTL ? 'فعال افسران' : 'Currently Active'}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-[8px] p-4 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-md bg-[#D7E3F9] text-[#2563EB] border border-[#D7E3F9] flex items-center justify-center shrink-0">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
              {isRTL ? 'تفویض کردہ مکانات' : 'Assigned Houses'}
            </span>
            <span className="text-xl font-bold text-[#535F71] block font-mono">
              {totalAssignedHouses} {isRTL ? 'سائٹس' : 'Sites'}
            </span>
            <span className="text-[11px] text-[#6F7A70]">
              {isRTL ? 'نگرانی کے تحت' : 'Under active supervision'}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-[8px] p-4 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-md bg-[#A1F5BB] text-[#0F6B3E] border border-[#95E9B0] flex items-center justify-center shrink-0">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
              {isRTL ? 'مکمل معائنے' : 'Completed Visits'}
            </span>
            <span className="text-xl font-bold text-[#0F6B3E] block font-mono">
              {totalCompletedVisits} {isRTL ? 'دورے' : 'Visits'}
            </span>
            <span className="text-[11px] text-[#0F6B3E] font-semibold">
              {isRTL ? 'ڈیٹا بیس ریکارڈز' : 'Recorded in Database'}
            </span>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-3.5 rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-3 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
        <div className="relative w-full lg:w-72 xl:w-80 shrink-0">
          <Search className={`h-4 w-4 text-[#6F7A70] absolute ${isRTL ? 'right-3' : 'left-3'} top-2 pointer-events-none`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'نام، ڈویژن، ضلع یا شناختی کارڈ تلاش کریں...' : 'Search name, ID, division, district, CNIC...'}
            className={`w-full ${isRTL ? 'pr-9 pl-8 text-right' : 'pl-9 pr-8'} py-1.5 text-xs bg-white border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] placeholder:text-[#6F7A70] transition`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute ${isRTL ? 'left-2.5' : 'right-2.5'} top-1.5 text-[#6F7A70] hover:text-[#111C2D] p-0.5 rounded hover:bg-[#FBF9F8] transition cursor-pointer`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-2.5 overflow-x-auto pb-1 lg:pb-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setSelectedFilter('ALL')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                selectedFilter === 'ALL' ? 'bg-[#00512C] text-white' : 'bg-[#F0F3FF] border border-[#BFC9BE] text-[#3F4941] hover:bg-[#FBF9F8]'
              }`}
            >
              {isRTL ? 'تمام' : 'All'}
            </button>
            <button
              onClick={() => setSelectedFilter('ACTIVE')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                selectedFilter === 'ACTIVE' ? 'bg-[#00512C] text-white' : 'bg-[#F0F3FF] border border-[#BFC9BE] text-[#3F4941] hover:bg-[#FBF9F8]'
              }`}
            >
              {isRTL ? 'فعال' : 'Active'}
            </button>
            <select
              value={['ALL', 'ACTIVE'].includes(selectedFilter) ? '' : selectedFilter}
              onChange={(e) => setSelectedFilter(e.target.value || 'ALL')}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white text-[#111C2D] border border-[#BFC9BE] focus:ring-2 focus:ring-[#00512C] cursor-pointer"
            >
              <option value="">{isRTL ? 'ڈویژن منتخب کریں (تمام 10)' : 'Filter Division (All 10)'}</option>
              {PUNJAB_DIVISIONS.map((div) => (
                <option key={div} value={div}>{div}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center bg-[#F0F3FF] p-0.5 rounded-md border border-[#BFC9BE] shrink-0">
            <button
              onClick={() => setViewMode('GRID')}
              className={`p-1.5 rounded transition cursor-pointer ${viewMode === 'GRID' ? 'bg-[#00512C] text-white' : 'text-[#6F7A70]'}`}
              title="Card Grid View"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('TABLE')}
              className={`p-1.5 rounded transition cursor-pointer ${viewMode === 'TABLE' ? 'bg-[#00512C] text-white' : 'text-[#6F7A70]'}`}
              title="Table View"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* GRID VIEW */}
      {viewMode === 'GRID' && filteredEngineers.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {paginatedEngineers.map((eng) => (
            <div
              key={eng.id}
              className="bg-white rounded-[8px] p-4 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] hover:border-[#00512C] transition duration-150 flex flex-col justify-between space-y-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative h-10 w-10 rounded-md bg-[#00512C] text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {getInitials(eng.name)}
                      <span
                        className={`absolute -bottom-1 -right-1 h-3 w-3 rounded-full border-2 border-white ${
                          eng.status === 'Active' ? 'bg-[#0F6B3E]' : 'bg-[#6F7A70]'
                        }`}
                      />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#111C2D] leading-tight">{eng.name}</h3>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="inline-block text-[10.5px] font-mono font-semibold text-[#00512C] bg-[#F0F3FF] px-2 py-0.5 rounded border border-[#95E9B0]">
                          {eng.pecNo}
                        </span>
                        <span className="text-[10.5px] font-mono font-semibold text-[#6F7A70]">#{eng.srNo}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedEngineerForDetails(eng)}
                    className="p-1.5 rounded-md bg-white hover:bg-[#F0F3FF] text-[#00512C] border border-[#BFC9BE] hover:border-[#00512C] transition cursor-pointer"
                    title={isRTL ? 'تفصیل دیکھیں' : 'View Engineer Details'}
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 pt-3 border-t border-[#E8EEFF] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#3F4941]">
                  <span className="flex items-center gap-1 font-semibold text-[#111C2D]">
                    <MapPin className="h-3.5 w-3.5 text-[#00512C] shrink-0" />
                    <span>{eng.assignedDivision}{eng.assignedDistrict && eng.assignedDistrict !== eng.assignedDivision ? ` • ${eng.assignedDistrict}` : ''}</span>
                  </span>
                  <span className="font-mono text-[#6F7A70]">{eng.contact || '—'}</span>
                </div>
                {eng.degree16 && (
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-[#6F7A70]">
                    <GraduationCap className="h-3 w-3 text-[#0F6B3E] shrink-0" />
                    <span className="truncate">{eng.degree16}{eng.degree18 ? ` (${eng.degree18})` : ''}</span>
                  </div>
                )}
              </div>

              {/* 2 Real Metric Blocks */}
              <div className="grid grid-cols-2 gap-2 text-center text-xs">
                <div className="p-2 rounded-md bg-[#F0F3FF] border border-[#E8EEFF]">
                  <span className="text-[10px] text-[#6F7A70] font-semibold block">{isRTL ? 'تفویض مکانات' : 'Assigned Houses'}</span>
                  <span className="font-mono font-bold text-[#111C2D] text-sm">{eng.assignedHousesCount}</span>
                </div>
                <div className="p-2 rounded-md bg-[#F0F3FF] border border-[#95E9B0]">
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

              <div className="pt-3 border-t border-[#E8EEFF] flex items-center justify-between gap-2">
                <button
                  onClick={() => setSelectedEngineerForDetails(eng)}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{isRTL ? 'تفصیل' : 'Details'}</span>
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleOpenEditEngineerModal(eng)}
                    className="p-2 rounded-lg border border-[#BFC9BE] text-[#00512C] hover:bg-[#F0F3FF] hover:border-[#00512C] transition cursor-pointer"
                    title={isRTL ? 'انجینئر میں ترمیم کریں' : 'Edit Engineer'}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}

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

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteEngineer(eng)}
                    className="p-2 rounded-lg border border-[#BA1A1A]/35 text-[#BA1A1A] hover:bg-[#FFDAD6] transition cursor-pointer"
                    title="Delete Engineer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TABLE VIEW */}
      {viewMode === 'TABLE' && filteredEngineers.length > 0 && (
        <div className="bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] overflow-hidden">
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[920px]">
              <thead>
                <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-2.5 px-3.5 whitespace-nowrap text-center">#</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر کی تفصیل' : 'Engineer Details'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'اہلیت و رجسٹریشن' : 'ID & Qualification'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ڈویژن و ضلع' : 'Division & District'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تفویض مکانات' : 'Assigned Houses'}</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-center">{isRTL ? 'مکمل دورے' : 'Completed Visits'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائیاں' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEFF]">
                {paginatedEngineers.map((eng) => (
                  <tr key={eng.id} className="h-[44px] hover:bg-[#F0F3FF] transition align-middle">
                    <td className="py-2.5 px-3.5 whitespace-nowrap text-center font-mono font-semibold text-[#6F7A70]">#{eng.srNo}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-md bg-[#00512C] text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(eng.name)}
                        </div>
                        <div>
                          <div onClick={() => setSelectedEngineerForDetails(eng)} className="font-semibold text-[#111C2D] text-xs hover:text-[#00512C] transition cursor-pointer">
                            {eng.name}
                          </div>
                          <div className="text-[11px] text-[#6F7A70] font-mono">{eng.contact || '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="font-mono font-semibold text-[#00512C] bg-[#F0F3FF] px-2 py-0.5 rounded border border-[#95E9B0] block w-fit">
                        {eng.pecNo}
                      </span>
                      <span className="text-[11px] text-[#6F7A70] block mt-0.5 truncate max-w-[180px]">{eng.degree16}</span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#111C2D]">
                      {eng.assignedDivision}{eng.assignedDistrict && eng.assignedDistrict !== eng.assignedDivision ? ` • ${eng.assignedDistrict}` : ''}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="font-mono font-semibold text-[#111C2D]">{eng.assignedHousesCount} Houses</span>
                      <div className="text-[10.5px] text-[#6F7A70] truncate max-w-[160px]">{eng.assignedHouses?.join(', ') || 'None'}</div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-center">
                      <span className="font-mono font-bold text-[#0F6B3E] text-xs">{eng.completedVisits}</span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                        eng.status === 'Active' ? 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]' : 'bg-[#F0F3FF] text-[#3F4941] border-[#BFC9BE]'
                      }`}>
                        {eng.status}
                      </span>
                    </td>
                    <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                      <div className={`flex items-center ${isRTL ? 'justify-start' : 'justify-end'} gap-2`}>
                        <button
                          onClick={() => setSelectedEngineerForDetails(eng)}
                          className="px-2.5 py-1 bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold rounded-md transition cursor-pointer"
                        >
                          {isRTL ? 'تفصیل' : 'Details'}
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleOpenEditEngineerModal(eng)}
                            className="p-1.5 rounded-md border border-[#BFC9BE] text-[#00512C] hover:bg-[#F0F3FF] hover:border-[#00512C] transition cursor-pointer"
                            title={isRTL ? 'انجینئر میں ترمیم کریں' : 'Edit Engineer'}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEngineer(eng)}
                            className="p-1.5 rounded-md border border-[#BA1A1A]/35 text-[#BA1A1A] hover:bg-[#FFDAD6] transition cursor-pointer"
                            title="Delete Engineer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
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
        <TablePagination
          totalItems={filteredEngineers.length}
          currentPage={safeCurrentPage}
          pageSize={ITEMS_PER_PAGE}
          onPageChange={setCurrentPage}
          isRTL={isRTL}
          itemLabel="engineers"
          className="rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)]"
        />
      ) : (
        <div className="bg-white rounded-[8px] p-12 text-center border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-3">
          <HardHat className="h-9 w-9 text-[#00512C] mx-auto" />
          <h3 className="text-sm font-bold text-[#111C2D]">{isRTL ? 'کوئی انجینئر نہیں ملا' : 'No Engineers Found'}</h3>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedFilter('ALL');
            }}
            className="px-4 py-1.5 bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            {isRTL ? 'فلٹر صاف کریں' : 'Clear Filters'}
          </button>
        </div>
      )}

      {/* MODAL: ENGINEER DETAILS */}
      {selectedEngineerForDetails && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-hidden">
          <div className="relative bg-white rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-[#BFC9BE] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#0F6B3E] bg-[#00512C] text-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-md bg-[#0F6B3E] border border-white/20 text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {getInitials(selectedEngineerForDetails.name)}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{selectedEngineerForDetails.name}</h3>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                    <span className="font-mono font-semibold text-[#95E9B0]">
                      {selectedEngineerForDetails.pecNo}
                    </span>
                    <span className="font-mono text-emerald-200/80">Sr #{selectedEngineerForDetails.srNo}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedEngineerForDetails(null)} className="p-1.5 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="p-3.5 rounded-lg bg-[#F0F3FF] border border-[#95E9B0] space-y-1.5">
                  <div className="font-bold text-[#00512C] uppercase tracking-wider flex items-center gap-2 text-[11px]">
                    <GraduationCap className="h-4 w-4 text-[#00512C]" />
                    <span>{isRTL ? 'تعلیمی قابلیت' : 'Qualifications'}</span>
                  </div>
                  <div><strong>16-Year:</strong> {selectedEngineerForDetails.degree16 || '—'}</div>
                  <div><strong>18-Year:</strong> {selectedEngineerForDetails.degree18 || '—'}</div>
                </div>

                <div className="p-3.5 rounded-lg bg-[#D7E3F9]/60 border border-[#D7E3F9] space-y-1.5">
                  <div className="font-bold text-[#535F71] uppercase tracking-wider flex items-center gap-2 text-[11px]">
                    <Building2 className="h-4 w-4 text-[#2563EB]" />
                    <span>{isRTL ? 'انتظامی تعیناتی' : 'Jurisdiction'}</span>
                  </div>
                  <div><strong>Division:</strong> {selectedEngineerForDetails.assignedDivision}</div>
                  <div><strong>District:</strong> {selectedEngineerForDetails.assignedDistrict || selectedEngineerForDetails.assignedDivision}</div>
                </div>

                <div className="p-3.5 rounded-lg bg-[#F0F3FF] border border-[#BFC9BE] space-y-1.5">
                  <div className="font-bold text-[#111C2D] uppercase tracking-wider flex items-center gap-2 text-[11px]">
                    <ShieldCheck className="h-4 w-4 text-[#00512C]" />
                    <span>{isRTL ? 'شناخت اور رابطہ' : 'Identity & Contact'}</span>
                  </div>
                  <div><strong>CNIC:</strong> {selectedEngineerForDetails.cnic || '—'}</div>
                  <div><strong>Email:</strong> {selectedEngineerForDetails.email || '—'}</div>
                  <div><strong>Phone:</strong> {selectedEngineerForDetails.contact || '—'}</div>
                </div>

                <div className="p-3.5 rounded-lg bg-[#F0F3FF] border border-[#95E9B0] space-y-1.5">
                  <div className="font-bold text-[#00512C] uppercase tracking-wider flex items-center gap-2 text-[11px]">
                    <ClipboardCheck className="h-4 w-4 text-[#0F6B3E]" />
                    <span>{isRTL ? 'کارکردگی' : 'Operations Summary'}</span>
                  </div>
                  <div><strong>Assigned Sites:</strong> {selectedEngineerForDetails.assignedHousesCount} Houses</div>
                  <div><strong>Completed Visits:</strong> {selectedEngineerForDetails.completedVisits} Visits</div>
                  <div><strong>Scheduled Visits:</strong> {selectedEngineerForDetails.pendingVisits} Pending</div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#E8EEFF] flex items-center justify-end gap-2 bg-[#F0F3FF]">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    const targetEng = selectedEngineerForDetails;
                    setSelectedEngineerForDetails(null);
                    handleOpenEditEngineerModal(targetEng);
                  }}
                  className="px-4 py-1.5 rounded-md border border-[#00512C] bg-white hover:bg-[#A1F5BB]/40 text-[#00512C] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>{isRTL ? 'ترمیم کریں' : 'Edit Engineer'}</span>
                </button>
              )}
              <button
                onClick={() => setSelectedEngineerForDetails(null)}
                className="px-4 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold cursor-pointer"
              >
                {isRTL ? 'بند کریں' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT ENGINEER (ALL 10 DIVISIONS + 41 DISTRICTS) */}
      {isAddEngineerModalOpen && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-[#BFC9BE] shadow-xl overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-[#0F6B3E] bg-[#00512C] text-white shrink-0">
              <BilingualTitle
                en={editingEngineer ? `Edit Field Engineer (${editingEngineer.pecNo})` : 'Register New Field Engineer'}
                ur={editingEngineer ? 'فیلڈ انجینئر کی تفصیلات میں ترمیم' : 'نیا فیلڈ انجینئر رجسٹر کریں'}
              />
              <button
                onClick={() => {
                  setIsAddEngineerModalOpen(false);
                  setEditingEngineer(null);
                }}
                className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddEngineerSubmit} noValidate className="p-5 overflow-y-auto space-y-4 text-xs">
              {Object.values(engineerFormErrors).some(Boolean) && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {Object.values(engineerFormErrors).filter(Boolean).map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <BilingualLabel en="Full Name" ur="مکمل نام" required />
                  <input
                    type="text"
                    placeholder="e.g. Engr. Bilal Raza"
                    value={newEngineerForm.name}
                    onChange={(e) => {
                      setNewEngineerForm({ ...newEngineerForm, name: e.target.value });
                      if (engineerFormErrors.name) setEngineerFormErrors((prev) => ({ ...prev, name: '' }));
                    }}
                    className={`w-full px-3.5 py-2 border rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${engineerFormErrors.name ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                  />
                </div>
                <div>
                  <BilingualLabel en="CNIC" ur="شناختی کارڈ" required />
                  <input
                    type="text"
                    placeholder="35202-1234567-1"
                    maxLength={15}
                    value={newEngineerForm.cnic}
                    onChange={(e) => handleEngineerCnicChange(e.target.value)}
                    className={`w-full px-3.5 py-2 border rounded-lg font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${engineerFormErrors.cnic ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                  />
                </div>
                <div>
                  <BilingualLabel en="Phone" ur="فون نمبر" required />
                  <input
                    type="text"
                    placeholder="+923001234567"
                    maxLength={13}
                    value={newEngineerForm.phone}
                    onChange={(e) => {
                      setNewEngineerForm({ ...newEngineerForm, phone: formatPakPhoneInput(e.target.value) });
                      if (engineerFormErrors.phone) setEngineerFormErrors((prev) => ({ ...prev, phone: '' }));
                    }}
                    className={`w-full px-3.5 py-2 border rounded-lg font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${engineerFormErrors.phone ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                  />
                </div>
                <div>
                  <BilingualLabel en="Email" ur="ای میل" required />
                  <input
                    type="email"
                    placeholder="engineer@gmail.com"
                    value={newEngineerForm.email}
                    onChange={(e) => {
                      setNewEngineerForm({ ...newEngineerForm, email: e.target.value });
                      if (engineerFormErrors.email) setEngineerFormErrors((prev) => ({ ...prev, email: '' }));
                    }}
                    className={`w-full px-3.5 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${
                      engineerFormErrors.email || (engEmailStatus.checked && !engEmailStatus.available)
                        ? 'border-[#BA1A1A] bg-[#FFDAD6]/40'
                        : engEmailStatus.checked && engEmailStatus.available
                        ? 'border-[#0F6B3E] bg-white'
                        : 'bg-white border-[#BFC9BE]'
                    }`}
                  />
                  {engEmailStatus.checking && (
                    <p className="mt-1 text-[10.5px] text-[#6F7A70]">Checking availability...</p>
                  )}
                  {!engEmailStatus.checking && engEmailStatus.checked && (
                    <p className={`mt-1 text-[10.5px] font-semibold ${engEmailStatus.available ? 'text-[#0F6B3E]' : 'text-[#BA1A1A]'}`}>
                      {engEmailStatus.message}
                    </p>
                  )}
                </div>
                <div>
                  <BilingualLabel
                    en={editingEngineer ? 'New Password (Optional)' : 'Password'}
                    ur={editingEngineer ? 'نیا پاس ورڈ (اختیاری)' : 'پاس ورڈ'}
                    required={!editingEngineer}
                  />
                  <div className="relative">
                    <Lock className="h-3.5 w-3.5 text-[#6F7A70] absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type={showEngineerPassword ? 'text' : 'password'}
                      placeholder={editingEngineer ? 'Leave blank to keep current password' : 'Enter password'}
                      value={newEngineerForm.password}
                      onChange={(e) => {
                        setNewEngineerForm({ ...newEngineerForm, password: e.target.value });
                        if (engineerFormErrors.password) setEngineerFormErrors((prev) => ({ ...prev, password: '' }));
                      }}
                      className={`w-full pl-8 pr-9 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${
                        engineerFormErrors.password ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowEngineerPassword((prev) => !prev)}
                      aria-label={showEngineerPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2 text-[#6F7A70] hover:text-[#00512C] cursor-pointer"
                    >
                      {showEngineerPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                    <span className={(newEngineerForm.password || '').length >= 8 ? 'text-[#0F6B3E]' : 'text-[#6F7A70]'}>8+ chars</span>
                    <span className="text-[#BFC9BE]">•</span>
                    <span className={/[A-Z]/.test(newEngineerForm.password || '') ? 'text-[#0F6B3E]' : 'text-[#6F7A70]'}>1 Capital</span>
                    <span className="text-[#BFC9BE]">•</span>
                    <span className={/\d/.test(newEngineerForm.password || '') ? 'text-[#0F6B3E]' : 'text-[#6F7A70]'}>1 Digit</span>
                    <span className="text-[#BFC9BE]">•</span>
                    <span className={/[^A-Za-z0-9]/.test(newEngineerForm.password || '') ? 'text-[#0F6B3E]' : 'text-[#6F7A70]'}>1 Special</span>
                  </div>
                </div>
                <div>
                  <BilingualLabel
                    en={editingEngineer ? 'Confirm New Password' : 'Confirm Password'}
                    ur="پاس ورڈ کی تصدیق"
                    required={!editingEngineer || Boolean(newEngineerForm.password)}
                  />
                  <div className="relative">
                    <Lock className="h-3.5 w-3.5 text-[#6F7A70] absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type={showEngineerConfirmPassword ? 'text' : 'password'}
                      placeholder={editingEngineer ? 'Confirm new password' : 'Confirm password'}
                      value={newEngineerForm.confirmPassword}
                      onChange={(e) => {
                        setNewEngineerForm({ ...newEngineerForm, confirmPassword: e.target.value });
                        if (engineerFormErrors.confirmPassword) setEngineerFormErrors((prev) => ({ ...prev, confirmPassword: '' }));
                      }}
                      className={`w-full pl-8 pr-9 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${
                        engineerFormErrors.confirmPassword
                          ? 'border-[#BA1A1A] bg-[#FFDAD6]/40'
                          : newEngineerForm.confirmPassword
                          ? newEngineerForm.confirmPassword === newEngineerForm.password
                            ? 'border-[#0F6B3E] bg-white'
                            : 'border-[#BA1A1A] bg-white'
                          : 'bg-white border-[#BFC9BE]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowEngineerConfirmPassword((prev) => !prev)}
                      aria-label={showEngineerConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-2 text-[#6F7A70] hover:text-[#00512C] cursor-pointer"
                    >
                      {showEngineerConfirmPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  {newEngineerForm.confirmPassword && (
                    <p className={`mt-1 text-[10px] font-semibold ${newEngineerForm.confirmPassword === newEngineerForm.password ? 'text-[#0F6B3E]' : 'text-[#BA1A1A]'}`}>
                      {newEngineerForm.confirmPassword === newEngineerForm.password ? 'Passwords match.' : 'Passwords do not match.'}
                    </p>
                  )}
                </div>
                <div>
                  <BilingualLabel en="16-Year Degree" ur="16 سالہ ڈگری" required />
                  <select
                    value={newEngineerForm.degree_16}
                    onChange={(e) => {
                      setNewEngineerForm({ ...newEngineerForm, degree_16: e.target.value });
                      if (engineerFormErrors.degree_16) setEngineerFormErrors((prev) => ({ ...prev, degree_16: '' }));
                    }}
                    className={`w-full px-3.5 py-2 border rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${engineerFormErrors.degree_16 ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                  >
                    {(newEngineerForm.degree_16 && !ENGINEER_16_YEAR_DEGREES.includes(newEngineerForm.degree_16)
                      ? [newEngineerForm.degree_16, ...ENGINEER_16_YEAR_DEGREES]
                      : ENGINEER_16_YEAR_DEGREES
                    ).map((deg) => (
                      <option key={deg} value={deg}>{deg}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <BilingualLabel en="18-Year Degree (Optional)" ur="18 سالہ ڈگری (اختیاری)" />
                  <select
                    value={newEngineerForm.degree_18}
                    onChange={(e) => setNewEngineerForm({ ...newEngineerForm, degree_18: e.target.value })}
                    className="w-full px-3.5 py-2 bg-white border border-[#BFC9BE] rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                  >
                    <option value="">None (Optional)</option>
                    {(newEngineerForm.degree_18 && !ENGINEER_18_YEAR_DEGREES.includes(newEngineerForm.degree_18)
                      ? [newEngineerForm.degree_18, ...ENGINEER_18_YEAR_DEGREES]
                      : ENGINEER_18_YEAR_DEGREES
                    ).map((deg) => (
                      <option key={deg} value={deg}>{deg}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <BilingualLabel en="Administrative Division (All 10)" ur="ڈویژن" required />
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
                      setEngineerFormErrors((prev) => ({ ...prev, division: '', assigned_district: '' }));
                    }}
                    className={`w-full px-3.5 py-2 border rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${engineerFormErrors.division ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                  >
                    {PUNJAB_DIVISIONS.map((div) => (
                      <option key={div} value={div}>{div}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <BilingualLabel en="Assigned District" ur="متعلقہ ضلع" required />
                  <select
                    value={newEngineerForm.assigned_district}
                    onChange={(e) => {
                      setNewEngineerForm({ ...newEngineerForm, assigned_district: e.target.value });
                      if (engineerFormErrors.assigned_district) setEngineerFormErrors((prev) => ({ ...prev, assigned_district: '' }));
                    }}
                    className={`w-full px-3.5 py-2 border rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${engineerFormErrors.assigned_district ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                  >
                    {((DIVISION_DISTRICTS[newEngineerForm.division] || []).includes(newEngineerForm.assigned_district) || !newEngineerForm.assigned_district
                      ? (DIVISION_DISTRICTS[newEngineerForm.division] || [])
                      : [newEngineerForm.assigned_district, ...(DIVISION_DISTRICTS[newEngineerForm.division] || [])]
                    ).map((dist) => (
                      <option key={dist} value={dist}>{dist}</option>
                    ))}
                  </select>
                </div>
                {editingEngineer && (
                  <div className="sm:col-span-2">
                    <BilingualLabel en="Account Status" ur="اکاؤنٹ کی حیثیت" />
                    <select
                      value={newEngineerForm.is_active ? 'ACTIVE' : 'INACTIVE'}
                      onChange={(e) => setNewEngineerForm({ ...newEngineerForm, is_active: e.target.value === 'ACTIVE' })}
                      className="w-full px-3.5 py-2 bg-white border border-[#BFC9BE] rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    >
                      <option value="ACTIVE">{isRTL ? 'فعال (Active)' : 'Active'}</option>
                      <option value="INACTIVE">{isRTL ? 'غیر فعال (Inactive)' : 'Inactive'}</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8EEFF]">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddEngineerModalOpen(false);
                    setEditingEngineer(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-[#BFC9BE] bg-white hover:bg-[#F0F3FF] text-[#3F4941] font-semibold cursor-pointer"
                >
                  {isRTL ? 'منسوخ کریں' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#00512C] hover:bg-[#0F6B3E] text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? (isRTL ? 'محفوظ ہو رہا ہے...' : 'Saving...')
                    : editingEngineer
                    ? (isRTL ? 'تبدیلیاں محفوظ کریں' : 'Save Changes')
                    : (isRTL ? 'انجینئر رجسٹر کریں' : 'Register Engineer')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE ENGINEER CONFIRMATION MODAL */}
      {confirmDeleteEngineer && (
        <div className="fixed inset-0 z-[110] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden shadow-xl border border-[#BFC9BE]">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E]">
              <h3 className="text-sm font-bold text-white">Delete Field Engineer</h3>
              <button
                type="button"
                onClick={() => setConfirmDeleteEngineer(null)}
                className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-[#3F4941] leading-relaxed">
                Are you sure you want to delete <strong className="text-[#111C2D]">{confirmDeleteEngineer.name}</strong> ({confirmDeleteEngineer.pecNo})? Any houses assigned to this engineer will be unassigned automatically.
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E8EEFF]">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteEngineer(null)}
                  className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] font-semibold hover:bg-[#FBF9F8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingEngineer}
                  onClick={async () => {
                    try {
                      setDeletingEngineer(true);
                      await deleteEngineer(confirmDeleteEngineer.id);
                      setConfirmDeleteEngineer(null);
                    } finally {
                      setDeletingEngineer(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-md bg-[#BA1A1A] hover:bg-red-800 text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {deletingEngineer ? 'Deleting...' : 'Delete Engineer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
