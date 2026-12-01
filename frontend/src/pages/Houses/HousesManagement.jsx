import React, { useState, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { projectsApi } from '../../api/endpoints';
import { generateDomainPdf } from '../../utils/pdfGenerator';
import {
  ALL_PUNJAB_DISTRICTS,
  DIVISION_DISTRICTS,
  PROJECT_TYPES,
  PUNJAB_DISTRICT_COORDS,
  PUNJAB_DIVISIONS,
} from '../../constants/acag';
import {
  Building2,
  Home,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Search,
  Filter,
  Eye,
  Check,
  X,
  UserCheck,
  Calendar,
  HardHat,
  Users,
  ShieldAlert,
  Camera,
  Plus,
  Download,
  RotateCcw,
  Sparkles,
  MapPin,
  Compass,
  CheckCircle,
  FileSpreadsheet,
  Upload,
  FileDown,
} from 'lucide-react';

export const HousesManagement = () => {
  const { isRTL } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');
  const initialTab = searchParams.get('tab') || 'ALL';

  const {
    houses,
    engineers,
    fetchBackendData,
    addHouse,
    approveHouse,
    rejectHouse,
    assignEngineerToHouse,
    updateHouseStatus,
    scheduleVisit,
    scheduleHouseReVisit,
  } = useDashboardData();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [districtFilter, setDistrictFilter] = useState('ALL');

  const [selectedHouse, setSelectedHouse] = useState(null);
  const [assignEngineerModalHouse, setAssignEngineerModalHouse] = useState(null);
  const [selectedEngineerId, setSelectedEngineerId] = useState('');

  const [rejectModalHouse, setRejectModalHouse] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [scheduleModalHouse, setScheduleModalHouse] = useState(null);
  const [visitScheduleForm, setVisitScheduleForm] = useState({
    engineerId: '',
    visitDate: new Date().toISOString().split('T')[0],
    visitTime: '10:00 AM',
    visitType: 'Construction Inspection',
    purpose: '',
    notes: '',
  });

  const [reVisitModalHouse, setReVisitModalHouse] = useState(null);
  const [reVisitForm, setReVisitForm] = useState({
    engineerId: '',
    visitDate: new Date().toISOString().split('T')[0],
    visitTime: '11:00 AM',
    reason: 'Site defect rectification verification',
  });

  // Add House Modal (Strictly Admin Registration Fields Only)
  const [isAddHouseModalOpen, setIsAddHouseModalOpen] = useState(false);
  const [addHouseTab, setAddHouseTab] = useState('BASIC'); // BASIC | LOCATION | ENGINEER
  const [step1Saved, setStep1Saved] = useState(false);
  const [step2Saved, setStep2Saved] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const initialAddHouseState = {
    ownerName: '',
    ownerCnic: '',
    ownerPhone: '',
    ownerEmail: '',
    division: 'Lahore',
    district: 'Lahore',
    tehsil: '',
    unionCouncil: '',
    address: '',
    projectType: '',
    lat: '',
    lng: '',
    engineerId: '',
    remarks: '',
  };
  const [addHouseForm, setAddHouseForm] = useState(initialAddHouseState);

  // CSV / Excel Bulk Import State
  const BULK_TEMPLATE_COLUMNS = [
    'House ID & Type',
    'Owner Info',
    'Location',
    'Assigned Engineer',
    'Milestone Progress',
    'Compliance (P/E/Q)',
    'Status',
    'Actions',
  ];
  const fileInputRef = useRef(null);
  const [isUploadExcelModalOpen, setIsUploadExcelModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [parsedRows, setParsedRows] = useState([]);
  const [ignoredColumns, setIgnoredColumns] = useState([]);
  const [uploadFilterTab, setUploadFilterTab] = useState('ALL');
  const [isImporting, setIsImporting] = useState(false);
  const [importSummary, setImportSummary] = useState(null);

  const districtsList = Array.from(
    new Set([...ALL_PUNJAB_DISTRICTS, ...houses.map((h) => h.district).filter(Boolean)])
  ).sort();

  const tabCounts = {
    ALL: houses.length,
    APPLICATIONS: houses.filter((h) => h.status === 'Pending').length,
    APPROVED: houses.filter((h) => h.status === 'Approved').length,
    UNDER_CONSTRUCTION: houses.filter((h) => h.status === 'Under Construction').length,
    REVISIT: houses.filter((h) => h.status === 'Re-Visit' || h.reInspectionRequired).length,
    COMPLETED: houses.filter((h) => h.status === 'Completed').length,
    REJECTED: houses.filter((h) => h.status === 'Rejected' && !h.reInspectionRequired).length,
  };

  const filteredHouses = houses.filter((h) => {
    if (activeTab === 'APPLICATIONS' && h.status !== 'Pending') return false;
    if (activeTab === 'APPROVED' && h.status !== 'Approved') return false;
    if (activeTab === 'UNDER_CONSTRUCTION' && h.status !== 'Under Construction') return false;
    if (activeTab === 'REVISIT' && !(h.status === 'Re-Visit' || h.reInspectionRequired)) return false;
    if (activeTab === 'COMPLETED' && h.status !== 'Completed') return false;
    if (activeTab === 'REJECTED' && (h.status !== 'Rejected' || h.reInspectionRequired)) return false;
    if (districtFilter !== 'ALL' && h.district !== districtFilter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        String(h.id || '').toLowerCase().includes(q) ||
        String(h.ownerName || '').toLowerCase().includes(q) ||
        String(h.ownerCnic || '').toLowerCase().includes(q) ||
        String(h.district || '').toLowerCase().includes(q) ||
        String(h.engineerName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleDownloadTemplate = async () => {
    try {
      const response = await projectsApi.downloadTemplate();
      const rawBlob = response instanceof Blob ? response : new Blob([response?.data || response], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(rawBlob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'ACAG_House_Import_Template.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const csvContent =
        'House ID & Type,Owner Info,Location,Assigned Engineer,Milestone Progress,Compliance (P/E/Q),Status,Actions\n' +
        '"ACAG-000101 | Under Construction","Muhammad Tariq | 35202-7654321-3 | 0300-1234567","Lahore | Lahore • Lahore City | House 12, Gulshan Ravi","Engr. Bilal Raza","Foundation (0%)","P:Pending / E:Pending / Q:Pending","Pending","View"\n' +
        '"Vacant Plot","Fatima Bibi | 38403-1234567-8 | 0321-9876543","Sargodha | Sargodha • Sargodha | Chak 42-SB","Engr. Ayesha Malik","Foundation (0%)","P:Pending / E:Pending / Q:Pending","Pending","View"\n';
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'ACAG_House_Import_Template.csv');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setIsParsingFile(true);
    setImportSummary(null);
    setParsedRows([]);
    setIgnoredColumns([]);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await projectsApi.previewImport(formData);
      const data = res?.data || res || {};
      setParsedRows(Array.isArray(data.rows) ? data.rows : []);
      setIgnoredColumns(Array.isArray(data.ignored_columns) ? data.ignored_columns : []);
    } catch (err) {
      alert(err?.response?.data?.message || 'Could not parse uploaded CSV/Excel file.');
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!selectedFile) return;
    setIsImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const res = await projectsApi.bulkImport(formData, true);
      const summary = res?.data?.successful_count !== undefined ? res.data : (res?.data?.data || res);
      setImportSummary(summary);
      await fetchBackendData();
    } catch (err) {
      alert(err?.response?.data?.message || 'Bulk import failed');
    } finally {
      setIsImporting(false);
    }
  };

  const handleCnicChange = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 13);
    let formatted = digits;
    if (digits.length > 5 && digits.length <= 12) {
      formatted = `${digits.slice(0, 5)}-${digits.slice(5)}`;
    } else if (digits.length > 12) {
      formatted = `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12, 13)}`;
    }
    setAddHouseForm((prev) => ({ ...prev, ownerCnic: formatted }));
    if (formErrors.ownerCnic) setFormErrors((prev) => ({ ...prev, ownerCnic: '' }));
  };

  const handleDivisionChange = (div) => {
    const firstDist = DIVISION_DISTRICTS[div]?.[0] || div;
    setAddHouseForm((prev) => ({
      ...prev,
      division: div,
      district: firstDist,
    }));
    setFormErrors((prev) => ({ ...prev, division: '', district: '' }));
  };

  const handleDistrictChange = (selectedDist) => {
    const meta = PUNJAB_DISTRICT_COORDS[selectedDist];
    setAddHouseForm((prev) => ({
      ...prev,
      district: selectedDist,
      division: meta?.division || prev.division,
    }));
    setFormErrors((prev) => ({ ...prev, district: '', division: '' }));
  };

  const handleDetectGps = async () => {
    setDetectingGps(true);
    setGpsNotice(null);
    setFormErrors((prev) => ({ ...prev, lat: '', lng: '' }));

    const getPos = (options) =>
      new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('UNSUPPORTED'));
          return;
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, options);
      });

    try {
      let pos;
      try {
        pos = await getPos({ enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 });
      } catch {
        pos = await getPos({ enableHighAccuracy: false, timeout: 7000, maximumAge: 300000 });
      }
      const lat = parseFloat(pos.coords.latitude.toFixed(6));
      const lng = parseFloat(pos.coords.longitude.toFixed(6));
      setAddHouseForm((prev) => ({ ...prev, lat, lng }));
      setGpsNotice({
        type: 'success',
        text: isRTL
          ? `لائیو جی پی ایس لوکیشن حاصل ہو گئی (${lat}, ${lng})`
          : `Live GPS coordinates detected (${lat}, ${lng}).`,
      });
    } catch {
      const refMeta =
        PUNJAB_DISTRICT_COORDS[addHouseForm.district] ||
        PUNJAB_DISTRICT_COORDS[addHouseForm.division] ||
        { lat: 31.5204, lng: 74.3587 };
      const lat = parseFloat(Number(refMeta.lat).toFixed(6));
      const lng = parseFloat(Number(refMeta.lng).toFixed(6));
      setAddHouseForm((prev) => ({ ...prev, lat, lng }));
      setGpsNotice({
        type: 'info',
        text: isRTL
          ? `براؤزر جی پی ایس دستیاب نہیں ہے — ${addHouseForm.district} کے مرکزی نقاط (${lat}, ${lng}) درج کر دیے گئے ہیں۔ ضرورت ہو تو دستی طور پر تبدیل کریں۔`
          : `Browser GPS permission denied or unavailable — applied ${addHouseForm.district}, Punjab reference coordinates (${lat}, ${lng}). You can refine them manually.`,
      });
    } finally {
      setDetectingGps(false);
    }
  };

  const validateStep1 = () => {
    const errors = {};
    if (!addHouseForm.ownerName?.trim()) errors.ownerName = 'Owner Name (*) is required.';
    const rawCnic = (addHouseForm.ownerCnic || '').replace(/\D/g, '');
    if (rawCnic.length !== 13) errors.ownerCnic = 'CNIC (*) must be 13 digits (XXXXX-XXXXXXX-X).';
    const rawPhone = (addHouseForm.ownerPhone || '').replace(/\D/g, '');
    if (!addHouseForm.ownerPhone?.trim() || rawPhone.length < 10) {
      errors.ownerPhone = 'Valid Contact Phone (*) is required (at least 10 digits).';
    }
    if (!addHouseForm.division?.trim()) errors.division = 'Division (*) is required.';
    if (!addHouseForm.district?.trim()) errors.district = 'District (*) is required.';
    if (!addHouseForm.address?.trim()) errors.address = 'Complete Address (*) is required.';
    return errors;
  };

  const validateStep2 = () => {
    const errors = {};
    if (!addHouseForm.projectType?.trim()) errors.projectType = 'Project Type (*) is required.';
    const latStr = String(addHouseForm.lat !== undefined && addHouseForm.lat !== null ? addHouseForm.lat : '').trim();
    const lngStr = String(addHouseForm.lng !== undefined && addHouseForm.lng !== null ? addHouseForm.lng : '').trim();
    const latNum = Number(latStr);
    const lngNum = Number(lngStr);
    if (latStr === '' || isNaN(latNum) || latNum < -90 || latNum > 90) {
      errors.lat = 'Valid Latitude (*) between -90 and 90 is required.';
    }
    if (lngStr === '' || isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      errors.lng = 'Valid Longitude (*) between -180 and 180 is required.';
    }
    return errors;
  };

  const handleSaveStep1AndNext = () => {
    const step1Errors = validateStep1();
    if (Object.keys(step1Errors).length > 0) {
      setFormErrors(step1Errors);
      setStep1Saved(false);
      return;
    }
    setFormErrors({});
    setStep1Saved(true);
    setAddHouseTab('LOCATION');
  };

  const handleSaveStep2AndNext = () => {
    const step1Errors = validateStep1();
    if (Object.keys(step1Errors).length > 0) {
      setFormErrors(step1Errors);
      setAddHouseTab('BASIC');
      return;
    }
    const step2Errors = validateStep2();
    if (Object.keys(step2Errors).length > 0) {
      setFormErrors(step2Errors);
      setStep2Saved(false);
      return;
    }
    setFormErrors({});
    setStep2Saved(true);
    setAddHouseTab('ENGINEER');
  };

  const handleSwitchAddHouseTab = (targetTab) => {
    if (targetTab === 'BASIC') {
      setFormErrors({});
      setAddHouseTab('BASIC');
      return;
    }
    const step1Errors = validateStep1();
    if (Object.keys(step1Errors).length > 0) {
      setFormErrors(step1Errors);
      setAddHouseTab('BASIC');
      return;
    }
    setStep1Saved(true);
    if (targetTab === 'LOCATION') {
      setFormErrors({});
      setAddHouseTab('LOCATION');
      return;
    }
    const step2Errors = validateStep2();
    if (Object.keys(step2Errors).length > 0) {
      setFormErrors(step2Errors);
      setAddHouseTab('LOCATION');
      return;
    }
    setStep2Saved(true);
    setFormErrors({});
    setAddHouseTab('ENGINEER');
  };

  const handleAddHouseSubmit = async (e) => {
    e.preventDefault();
    const step1Errors = validateStep1();
    if (Object.keys(step1Errors).length > 0) {
      setFormErrors(step1Errors);
      setAddHouseTab('BASIC');
      return;
    }
    const step2Errors = validateStep2();
    if (Object.keys(step2Errors).length > 0) {
      setFormErrors(step2Errors);
      setAddHouseTab('LOCATION');
      return;
    }

    setIsSubmitting(true);
    try {
      await addHouse(addHouseForm);
      setIsAddHouseModalOpen(false);
      setAddHouseForm(initialAddHouseState);
      setFormErrors({});
      setStep1Saved(false);
      setStep2Saved(false);
      setGpsNotice(null);
      setAddHouseTab('BASIC');
    } catch (err) {
      const details = err?.response?.data?.details;
      const msg = details ? JSON.stringify(details) : (err?.response?.data?.message || err?.message);
      setFormErrors({ submit: `Could not save house: ${msg}` });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignEngineerSubmit = async (e) => {
    e.preventDefault();
    if (assignEngineerModalHouse && selectedEngineerId) {
      await assignEngineerToHouse(assignEngineerModalHouse.id, selectedEngineerId);
      setAssignEngineerModalHouse(null);
      setSelectedEngineerId('');
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (rejectModalHouse) {
      await rejectHouse(rejectModalHouse.id, rejectReason);
      setRejectModalHouse(null);
      setRejectReason('');
    }
  };

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (scheduleModalHouse) {
      await scheduleVisit({
        houseId: scheduleModalHouse.id,
        engineerId: visitScheduleForm.engineerId || engineers[0]?.id,
        visitType: visitScheduleForm.visitType,
        visitDate: visitScheduleForm.visitDate,
        visitTime: visitScheduleForm.visitTime,
        purpose: visitScheduleForm.notes || visitScheduleForm.purpose,
      });
      setScheduleModalHouse(null);
    }
  };

  const handleReVisitSubmit = async (e) => {
    e.preventDefault();
    if (reVisitModalHouse) {
      await scheduleHouseReVisit(
        reVisitModalHouse.id,
        reVisitForm.engineerId || engineers[0]?.id,
        reVisitForm.visitDate,
        reVisitForm.visitTime,
        reVisitForm.reason
      );
      setReVisitModalHouse(null);
    }
  };

  const compliancePill = (code, label, statusVal) => {
    const val = String(statusVal || 'PENDING').toUpperCase();
    const cls =
      val === 'COMPLIANT' || val === 'COMPLETED'
        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
        : val === 'NON_COMPLIANT' || val === 'ISSUE_REPORTED'
        ? 'bg-rose-50 text-rose-800 border-rose-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';
    return (
      <span title={`${label}: ${val}`} className={`px-1.5 py-0.5 rounded text-[9.5px] font-black border ${cls}`}>
        {code}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            {isRTL ? 'مکانات و درخواستوں کا انتظام' : 'Houses & Beneficiary Management'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRTL
              ? 'تمام 10 ڈویژنز اور 41 اضلاع میں اے سی اے جی مکانات کی رجسٹریشن، انجینئر تفویض اور تعمیراتی تعمیل'
              : 'Manage ACAG house registrations, field engineer assignments, compliance statuses, and 15-milestone progress across 10 divisions'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setAddHouseForm(initialAddHouseState);
              setFormErrors({});
              setStep1Saved(false);
              setStep2Saved(false);
              setGpsNotice(null);
              setAddHouseTab('BASIC');
              setIsAddHouseModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white text-xs font-extrabold shadow-md flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{isRTL ? 'نیا گھر شامل کریں' : 'Add House'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedFile(null);
              setParsedRows([]);
              setIgnoredColumns([]);
              setImportSummary(null);
              setIsUploadExcelModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white text-xs font-extrabold shadow-md flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{isRTL ? 'ایکسل / سی ایس وی اپ لوڈ' : 'Upload CSV / Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => generateDomainPdf({ domain: 'CONSTRUCTION', houses: filteredHouses, districtFilter: districtFilter === 'ALL' ? 'All Districts' : districtFilter })}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-bold shadow-2xs hover:bg-slate-50 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-4 w-4 text-orange-600" />
            <span>{isRTL ? 'پی ڈی ایف ایکسپورٹ' : 'Export PDF'}</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200">
        {[
          { id: 'ALL', label: isRTL ? 'تمام مکانات' : 'All Houses' },
          { id: 'APPLICATIONS', label: isRTL ? 'زیر التواء' : 'Pending' },
          { id: 'APPROVED', label: isRTL ? 'منظور شدہ' : 'Approved' },
          { id: 'UNDER_CONSTRUCTION', label: isRTL ? 'زیر تعمیر' : 'Under Construction' },
          { id: 'REVISIT', label: isRTL ? 'دوبارہ معائنہ' : 'Re-Visit' },
          { id: 'COMPLETED', label: isRTL ? 'مکمل شدہ' : 'Completed' },
          { id: 'REJECTED', label: isRTL ? 'مسترد شدہ' : 'Rejected' },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 text-white shadow-md'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ltr-isolate ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                {tabCounts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & District Filter */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-3xl border border-slate-200/80 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className={`h-4 w-4 text-slate-400 absolute ${isRTL ? 'right-3.5' : 'left-3.5'} top-3`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'مکان، مالک، شناختی کارڈ، انجینئر تلاش کریں...' : 'Search by House ID, owner, CNIC, engineer...'}
            className={`w-full ${isRTL ? 'pr-10 pl-9 text-right' : 'pl-10 pr-9'} py-2 text-xs bg-slate-50/80 border border-slate-200/90 rounded-2xl focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600`}
          />
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <Filter className="h-3.5 w-3.5 text-orange-600" />
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="px-3.5 py-2 text-xs bg-slate-50/80 border border-slate-200/90 rounded-2xl text-slate-800 font-bold cursor-pointer"
          >
            <option value="ALL">{isRTL ? 'تمام 41 اضلاع' : 'All 41 Punjab Districts'}</option>
            {districtsList.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Houses Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto w-full min-w-0">
          <table className="w-full text-xs min-w-[900px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-extrabold uppercase tracking-wider">
                <th className={`py-3.5 px-5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان نمبر و قسم' : 'House ID & Type'}</th>
                <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مالک کی تفصیل' : 'Owner Info'}</th>
                <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ڈویژن و ضلع' : 'Location'}</th>
                <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر' : 'Assigned Engineer'}</th>
                <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مرحلہ و پیش رفت' : 'Milestone Progress'}</th>
                <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تعمیل (P / E / Q)' : 'Compliance (P/E/Q)'}</th>
                <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                <th className={`py-3.5 px-5 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائیاں' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredHouses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    {isRTL ? 'ڈیٹا بیس میں ابھی کوئی مکان رجسٹرڈ نہیں۔' : 'No houses found matching filters.'}
                  </td>
                </tr>
              ) : (
                filteredHouses.map((h) => (
                  <tr key={h.id} className={`hover:bg-slate-50/80 transition ${highlightId === h.id ? 'bg-orange-50/60 ring-2 ring-orange-300' : ''}`}>
                    <td className="py-4 px-5">
                      <div className="font-mono font-black text-orange-700 ltr-isolate">{h.id}</div>
                      <span className="inline-block mt-0.5 px-2 py-0.2 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                        {h.projectTypeLabel}
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-extrabold text-slate-900">{h.ownerName}</div>
                      <div className="text-[10px] text-slate-500 font-mono ltr-isolate">{h.ownerCnic}</div>
                      <div className="text-[10px] text-slate-400 ltr-isolate">{h.ownerPhone}</div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-bold text-slate-800">{h.district}</div>
                      <div className="text-[10px] text-slate-500 truncate max-w-[160px]">{h.division} • {h.tehsil}</div>
                    </td>

                    <td className="py-4 px-4">
                      {h.engineerName !== 'Unassigned' ? (
                        <div className="flex items-center gap-1.5">
                          <HardHat className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                          <span className="font-bold text-slate-800">{h.engineerName}</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setAssignEngineerModalHouse(h);
                            setSelectedEngineerId(engineers[0]?.id || '');
                          }}
                          className="px-2 py-0.5 rounded-lg bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-black hover:bg-orange-100 cursor-pointer"
                        >
                          {isRTL ? '+ انجینئر تفویض کریں' : '+ Assign Engineer'}
                        </button>
                      )}
                    </td>

                    <td className="py-4 px-4 min-w-[140px]">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-700 mb-1">
                        <span className="truncate max-w-[100px]">{h.phase}</span>
                        <span className="font-mono ltr-isolate">{h.progressPct}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${h.progressPct}%` }}
                          className={`h-full rounded-full ${h.progressPct === 100 ? 'bg-emerald-600' : h.progressPct > 50 ? 'bg-blue-600' : 'bg-amber-500'}`}
                        />
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="flex items-center gap-1">
                        {compliancePill('P', 'Plans Status', h.plansStatus)}
                        {compliancePill('E', 'Environment Status', h.environmentStatus)}
                        {compliancePill('Q', 'Quality Status', h.qualityStatus)}
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                          h.status === 'Completed'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : h.status === 'Under Construction'
                            ? 'bg-blue-50 text-blue-800 border border-blue-200'
                            : h.status === 'Re-Visit' || h.reInspectionRequired
                            ? 'bg-purple-100 text-purple-800 border border-purple-300'
                            : h.status === 'Approved'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : h.status === 'Rejected'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {h.status}
                      </span>
                    </td>

                    <td className={`py-4 px-5 ${isRTL ? 'text-left' : 'text-right'}`}>
                      <div className={`flex items-center ${isRTL ? 'justify-start' : 'justify-end'} gap-1.5`}>
                        <button
                          onClick={() => setSelectedHouse(h)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-orange-700 hover:bg-orange-50 transition cursor-pointer"
                          title="View 360° House Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>

                        {h.status === 'Pending' && (
                          <>
                            <button
                              onClick={() => approveHouse(h.id)}
                              className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition cursor-pointer"
                              title="Approve Application"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setRejectModalHouse(h)}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition cursor-pointer"
                              title="Reject Application"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}

                        <button
                          onClick={() => {
                            setAssignEngineerModalHouse(h);
                            setSelectedEngineerId(h.engineerId || engineers[0]?.id || '');
                          }}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-indigo-700 hover:bg-indigo-50 transition cursor-pointer"
                          title="Assign Engineer"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            setScheduleModalHouse(h);
                            setVisitScheduleForm({
                              ...visitScheduleForm,
                              engineerId: h.engineerId || engineers[0]?.id || '',
                            });
                          }}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-orange-700 hover:bg-orange-50 transition cursor-pointer"
                          title="Schedule Visit"
                        >
                          <Calendar className="h-3.5 w-3.5" />
                        </button>

                        {(h.status === 'Rejected' || h.status === 'Re-Visit' || h.reInspectionRequired) && (
                          <button
                            onClick={() => {
                              setReVisitModalHouse(h);
                              setReVisitForm({
                                engineerId: h.engineerId || engineers[0]?.id || '',
                                visitDate: new Date().toISOString().split('T')[0],
                                visitTime: '11:00 AM',
                                reason: h.revisitReason || 'Re-inspection verification',
                              });
                            }}
                            className="px-2 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100 text-[10px] font-black cursor-pointer flex items-center gap-1"
                            title="Schedule Re-Visit"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Re-Visit</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: 360° HOUSE DETAILS */}
      {selectedHouse && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl p-6 space-y-6">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-orange-50 border border-orange-200 text-orange-700 flex items-center justify-center">
                  <Home className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-black text-slate-900">{selectedHouse.id}</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-800 border">
                      {selectedHouse.status}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                      {selectedHouse.projectTypeLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{selectedHouse.address}</p>
                </div>
              </div>
              <button onClick={() => setSelectedHouse(null)} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-[10px] text-slate-400 font-black uppercase">Owner</span>
                <div className="font-black text-slate-900 mt-0.5">{selectedHouse.ownerName}</div>
                <div className="text-[10px] text-slate-500 font-mono">{selectedHouse.ownerCnic}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-[10px] text-slate-400 font-black uppercase">Phase & Progress</span>
                <div className="font-black text-slate-900 mt-0.5">{selectedHouse.phase} ({selectedHouse.stage})</div>
                <div className="text-[10px] text-emerald-600 font-bold">{selectedHouse.progressPct}% Completed</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-[10px] text-slate-400 font-black uppercase">Program Spec</span>
                <div className="font-black text-slate-900 mt-0.5">Single Storey</div>
                <div className="text-[10px] text-slate-500">Max 800 sq.ft (ACAG)</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-[10px] text-slate-400 font-black uppercase">Assigned Engineer</span>
                <div className="font-black text-slate-900 mt-0.5 truncate">{selectedHouse.engineerName}</div>
                <div className="text-[10px] text-orange-700 font-bold">Field Officer</div>
              </div>
            </div>

            {/* Real Photo & GIS Telemetry */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 h-48 flex items-center justify-center">
                {selectedHouse.photos && selectedHouse.photos.length > 0 ? (
                  <img src={selectedHouse.photos[0]} alt="Site Evidence" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center text-slate-400 text-xs flex flex-col items-center gap-1.5">
                    <Camera className="h-7 w-7 text-slate-300" />
                    <span>{isRTL ? 'ابھی تک سائٹ کی کوئی تصویر اپ لوڈ نہیں ہوئی' : 'No site inspection photo uploaded yet'}</span>
                  </div>
                )}
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col justify-between text-xs">
                <div className="space-y-1.5">
                  <h3 className="font-black text-slate-900 mb-2">Location & Compliance Status</h3>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Division / District:</span>
                    <span className="font-bold">{selectedHouse.division} / {selectedHouse.district}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">GPS Coordinates:</span>
                    <span className="font-mono font-bold text-orange-800">{selectedHouse.lat}, {selectedHouse.lng}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Plans / Env / Quality:</span>
                    <span className="font-bold">{selectedHouse.plansStatus} / {selectedHouse.environmentStatus} / {selectedHouse.qualityStatus}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center gap-2">
                  <select
                    value={selectedHouse.status}
                    onChange={async (e) => {
                      const nextStatus = e.target.value;
                      await updateHouseStatus(selectedHouse.id, nextStatus);
                      setSelectedHouse({ ...selectedHouse, status: nextStatus });
                    }}
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-xs"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Under Construction">Under Construction</option>
                    <option value="Re-Visit">Re-Visit</option>
                    <option value="Completed">Completed</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                  <button
                    onClick={() => {
                      setSelectedHouse(null);
                      navigate(`/gis-map?houseId=${selectedHouse.id}`);
                    }}
                    className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
                  >
                    GIS Map
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedHouse(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                {isRTL ? 'بند کریں' : 'Close'}
              </button>
              {selectedHouse.status === 'Pending' && (
                <button
                  type="button"
                  onClick={async () => {
                    await approveHouse(selectedHouse.id);
                    setSelectedHouse(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  {isRTL ? 'منظور کریں' : 'Approve Application'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD HOUSE (STRICTLY ADMIN REGISTRATION FIELDS ONLY) */}
      {isAddHouseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex items-start justify-between shrink-0">
              <div>
                <h2 className="text-base sm:text-lg font-black">
                  {isRTL ? 'نیا گھر رجسٹر کریں' : 'Register New ACAG House'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Admin registration only — Plot planning (single-storey, max 800 sq.ft) & milestone progress are captured in the Field Mobile App
                </p>
              </div>
              <button onClick={() => setIsAddHouseModalOpen(false)} className="p-2 rounded-xl text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-2 bg-slate-50 border-b border-slate-200 overflow-x-auto text-xs font-bold shrink-0">
              {[
                { id: 'BASIC', label: '1. Owner & Address *', icon: Users, done: step1Saved },
                { id: 'LOCATION', label: '2. Project Type & GPS *', icon: MapPin, done: step2Saved },
                { id: 'ENGINEER', label: '3. Field Engineer', icon: HardHat, done: false },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSwitchAddHouseTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      addHouseTab === tab.id
                        ? 'bg-emerald-600 text-white font-extrabold'
                        : tab.done
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                    {tab.done && addHouseTab !== tab.id && <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleAddHouseSubmit} noValidate className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs">
              {Object.keys(formErrors).length > 0 && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {Object.values(formErrors).filter(Boolean).map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                </div>
              )}

              {addHouseTab === 'BASIC' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Owner Name <span className="text-rose-500">*</span></label>
                      <input
                        type="text"
                        value={addHouseForm.ownerName}
                        onChange={(e) => {
                          setAddHouseForm({ ...addHouseForm, ownerName: e.target.value });
                          if (formErrors.ownerName) setFormErrors((prev) => ({ ...prev, ownerName: '' }));
                        }}
                        className={`w-full px-3 py-2 border rounded-xl font-bold ${formErrors.ownerName ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">CNIC <span className="text-rose-500">*</span></label>
                      <input
                        type="text"
                        value={addHouseForm.ownerCnic}
                        onChange={(e) => handleCnicChange(e.target.value)}
                        placeholder="35202-1234567-1"
                        maxLength={15}
                        className={`w-full px-3 py-2 border rounded-xl font-mono font-bold ${formErrors.ownerCnic ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Contact Phone <span className="text-rose-500">*</span></label>
                      <input
                        type="text"
                        value={addHouseForm.ownerPhone}
                        onChange={(e) => {
                          setAddHouseForm({ ...addHouseForm, ownerPhone: e.target.value });
                          if (formErrors.ownerPhone) setFormErrors((prev) => ({ ...prev, ownerPhone: '' }));
                        }}
                        placeholder="0300-1234567"
                        className={`w-full px-3 py-2 border rounded-xl font-mono font-bold ${formErrors.ownerPhone ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Email (Optional)</label>
                      <input
                        type="email"
                        value={addHouseForm.ownerEmail}
                        onChange={(e) => setAddHouseForm({ ...addHouseForm, ownerEmail: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Division (All 10) <span className="text-rose-500">*</span></label>
                      <select
                        value={addHouseForm.division}
                        onChange={(e) => handleDivisionChange(e.target.value)}
                        className={`w-full px-3 py-2 border rounded-xl font-bold ${formErrors.division ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                      >
                        {PUNJAB_DIVISIONS.map((div) => <option key={div} value={div}>{div}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">District (All 41) <span className="text-rose-500">*</span></label>
                      <select
                        value={addHouseForm.district}
                        onChange={(e) => handleDistrictChange(e.target.value)}
                        className={`w-full px-3 py-2 border rounded-xl font-bold ${formErrors.district ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                      >
                        {(DIVISION_DISTRICTS[addHouseForm.division] || ALL_PUNJAB_DISTRICTS).map((dist) => (
                          <option key={dist} value={dist}>{dist}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Tehsil</label>
                      <input
                        type="text"
                        value={addHouseForm.tehsil}
                        onChange={(e) => setAddHouseForm({ ...addHouseForm, tehsil: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Union Council (UC)</label>
                      <input
                        type="text"
                        value={addHouseForm.unionCouncil}
                        onChange={(e) => setAddHouseForm({ ...addHouseForm, unionCouncil: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Complete Address <span className="text-rose-500">*</span></label>
                    <textarea
                      value={addHouseForm.address}
                      onChange={(e) => {
                        setAddHouseForm({ ...addHouseForm, address: e.target.value });
                        if (formErrors.address) setFormErrors((prev) => ({ ...prev, address: '' }));
                      }}
                      rows={2}
                      className={`w-full px-3 py-2 border rounded-xl ${formErrors.address ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                    />
                  </div>
                </div>
              )}

              {addHouseTab === 'LOCATION' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Project Type <span className="text-rose-500">*</span></label>
                    <select
                      value={addHouseForm.projectType}
                      onChange={(e) => {
                        setAddHouseForm({ ...addHouseForm, projectType: e.target.value });
                        if (formErrors.projectType) setFormErrors((prev) => ({ ...prev, projectType: '' }));
                      }}
                      className={`w-full px-3 py-2 border rounded-xl font-bold ${formErrors.projectType ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                    >
                      <option value="">-- Select Project Type --</option>
                      {PROJECT_TYPES.map((pt) => (
                        <option key={pt.value} value={pt.value}>
                          {pt.label} ({pt.urdu})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 font-semibold text-[11px]">
                    ACAG Program Policy: Strictly Single-Storey construction up to 800 sq.ft max covered area. House plan dimensions are recorded on the Field Engineer Mobile App.
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-slate-800">GPS Coordinates <span className="text-rose-500">*</span></span>
                    <button
                      type="button"
                      onClick={handleDetectGps}
                      disabled={detectingGps}
                      className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Compass className={`h-3.5 w-3.5 ${detectingGps ? 'animate-spin' : ''}`} />
                      <span>{detectingGps ? 'Detecting GPS...' : 'Detect My Location'}</span>
                    </button>
                  </div>

                  {gpsNotice && (
                    <div
                      className={`p-3 rounded-xl border text-[11px] font-semibold ${
                        gpsNotice.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-sky-50 border-sky-200 text-sky-800'
                      }`}
                    >
                      {gpsNotice.text}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Latitude <span className="text-rose-500">*</span></label>
                      <input
                        type="number"
                        step="0.000001"
                        min="-90"
                        max="90"
                        placeholder="e.g. 31.520400"
                        value={addHouseForm.lat}
                        onChange={(e) => {
                          setAddHouseForm({ ...addHouseForm, lat: e.target.value });
                          if (formErrors.lat) setFormErrors((prev) => ({ ...prev, lat: '' }));
                        }}
                        className={`w-full px-3 py-2 border rounded-xl font-mono font-bold ${formErrors.lat ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Longitude <span className="text-rose-500">*</span></label>
                      <input
                        type="number"
                        step="0.000001"
                        min="-180"
                        max="180"
                        placeholder="e.g. 74.358700"
                        value={addHouseForm.lng}
                        onChange={(e) => {
                          setAddHouseForm({ ...addHouseForm, lng: e.target.value });
                          if (formErrors.lng) setFormErrors((prev) => ({ ...prev, lng: '' }));
                        }}
                        className={`w-full px-3 py-2 border rounded-xl font-mono font-bold ${formErrors.lng ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50 border-slate-200'}`}
                      />
                    </div>
                  </div>
                </div>
              )}

              {addHouseTab === 'ENGINEER' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-950 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <span className="font-bold text-emerald-800">Owner:</span> {addHouseForm.ownerName} ({addHouseForm.ownerCnic})
                    </div>
                    <div>
                      <span className="font-bold text-emerald-800">Location:</span> {addHouseForm.district}, {addHouseForm.division}
                    </div>
                    <div>
                      <span className="font-bold text-emerald-800">Project Type:</span>{' '}
                      {PROJECT_TYPES.find((p) => p.value === addHouseForm.projectType)?.label || addHouseForm.projectType}
                    </div>
                    <div className="ltr-isolate">
                      <span className="font-bold text-emerald-800">GPS:</span> {addHouseForm.lat}, {addHouseForm.lng}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Assigned Field Engineer</label>
                    <select
                      value={addHouseForm.engineerId}
                      onChange={(e) => setAddHouseForm({ ...addHouseForm, engineerId: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                    >
                      <option value="">Unassigned (Assign Later)</option>
                      {engineers.map((eng) => (
                        <option key={eng.id} value={eng.id}>
                          {eng.name} — {eng.pecNo} ({eng.assignedDivision})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">Remarks (Optional)</label>
                    <textarea
                      value={addHouseForm.remarks}
                      onChange={(e) => setAddHouseForm({ ...addHouseForm, remarks: e.target.value })}
                      rows={3}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-slate-200 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  {addHouseTab !== 'BASIC' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormErrors({});
                        setAddHouseTab(addHouseTab === 'ENGINEER' ? 'LOCATION' : 'BASIC');
                      }}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer hover:bg-slate-50"
                    >
                      Back
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddHouseModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 font-bold cursor-pointer hover:bg-slate-50"
                  >
                    Cancel
                  </button>

                  {addHouseTab === 'BASIC' && (
                    <button
                      type="button"
                      onClick={handleSaveStep1AndNext}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow-md cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle className="h-4 w-4" />
                      <span>{isRTL ? 'محفوظ کریں اور اگلا مرحلہ ←' : 'Save & Next →'}</span>
                    </button>
                  )}

                  {addHouseTab === 'LOCATION' && (
                    <button
                      type="button"
                      onClick={handleSaveStep2AndNext}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow-md cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle className="h-4 w-4" />
                      <span>{isRTL ? 'محفوظ کریں اور اگلا مرحلہ ←' : 'Save & Next →'}</span>
                    </button>
                  )}

                  {addHouseTab === 'ENGINEER' && (
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow-md cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <CheckCircle className="h-4 w-4" />
                      <span>{isSubmitting ? 'Saving...' : 'Save House to Database'}</span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BULK CSV/EXCEL IMPORT (CLEAN TEMPLATE & VALIDATION) */}
      {isUploadExcelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-700 to-indigo-700 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="h-6 w-6 text-blue-200 shrink-0" />
                <div>
                  <h2 className="text-base font-black">Bulk House Upload (CSV / Excel)</h2>
                  <p className="text-xs text-blue-100">
                    Template columns only — any extra columns in uploaded Excel/CSV files are set to null and ignored.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="h-4 w-4" />
                  <span>Download Template</span>
                </button>
                <button onClick={() => setIsUploadExcelModalOpen(false)} className="p-1.5 hover:bg-white/10 rounded-xl cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[11px] font-black text-slate-700 uppercase tracking-wider">
                  Download Template Columns (Allowed Import Columns)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BULK_TEMPLATE_COLUMNS.map((col) => (
                    <span
                      key={col}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-800"
                    >
                      {col}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Any columns outside these 8 headers in an uploaded CSV/Excel file will automatically be set to <code className="font-mono font-bold text-slate-700">null</code> and skipped while valid rows are imported.
                </p>
              </div>

              {importSummary ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold text-xs">
                    Import Complete: {importSummary.successful_count || 0} created, {importSummary.duplicate_count || 0} duplicates, {importSummary.failed_count || 0} failed.
                  </div>
                  {importSummary.ignored_columns?.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                      Extra columns set to null (ignored): {importSummary.ignored_columns.join(', ')}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-8 text-center cursor-pointer bg-slate-50"
                  >
                    <Upload className="h-8 w-8 text-blue-600 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-800">
                      {isParsingFile ? 'Parsing file...' : selectedFile ? selectedFile.name : 'Click to select .csv or .xlsx file'}
                    </p>
                    <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" onChange={handleFileChange} className="hidden" />
                  </div>

                  {ignoredColumns.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                      Extra columns outside template (set to null & ignored): {ignoredColumns.join(', ')}
                    </div>
                  )}

                  {parsedRows.length > 0 && (
                    <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                      <table className="w-full text-xs min-w-[920px]">
                        <thead>
                          <tr className="bg-slate-50 border-b text-slate-500 font-bold">
                            <th className="p-2.5 text-left">Check</th>
                            <th className="p-2.5 text-left">House ID & Type</th>
                            <th className="p-2.5 text-left">Owner Info</th>
                            <th className="p-2.5 text-left">Location</th>
                            <th className="p-2.5 text-left">Assigned Engineer</th>
                            <th className="p-2.5 text-left">Milestone Progress</th>
                            <th className="p-2.5 text-left">Compliance (P/E/Q)</th>
                            <th className="p-2.5 text-left">Status</th>
                            <th className="p-2.5 text-left">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {parsedRows.slice(0, 25).map((row) => (
                            <tr key={row.rowIndex}>
                              <td className="p-2.5 whitespace-nowrap">
                                {row.isValid ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">Ready</span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                                    {row.isDuplicate ? row.duplicateReason : row.errors.join(', ')}
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5 font-bold">{row.houseIdType}</td>
                              <td className="p-2.5 font-semibold">{row.ownerInfo}</td>
                              <td className="p-2.5">{row.location}</td>
                              <td className="p-2.5">{row.assignedEngineer}</td>
                              <td className="p-2.5">{row.milestoneProgress}</td>
                              <td className="p-2.5">{row.compliancePEQ}</td>
                              <td className="p-2.5">{row.status}</td>
                              <td className="p-2.5 text-slate-400">{row.actions || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsUploadExcelModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
              {!importSummary && selectedFile && (
                <button
                  type="button"
                  onClick={handleExecuteImport}
                  disabled={isImporting}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  {isImporting ? 'Importing...' : 'Execute Bulk Import'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ASSIGN ENGINEER MODAL */}
      {assignEngineerModalHouse && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">Assign Field Engineer — {assignEngineerModalHouse.id}</h3>
              <button onClick={() => setAssignEngineerModalHouse(null)} className="p-1.5 rounded-lg text-slate-400 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleAssignEngineerSubmit} className="space-y-4 text-xs">
              <select
                value={selectedEngineerId}
                onChange={(e) => setSelectedEngineerId(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              >
                <option value="">Select Field Engineer</option>
                {engineers.map((eng) => (
                  <option key={eng.id} value={eng.id}>{eng.name} ({eng.assignedDivision})</option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAssignEngineerModalHouse(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 text-white font-extrabold cursor-pointer">Confirm</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REJECT MODAL */}
      {rejectModalHouse && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-rose-700">Reject Application — {rejectModalHouse.id}</h3>
              <button onClick={() => setRejectModalHouse(null)} className="p-1.5 rounded-lg text-slate-400 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleRejectSubmit} className="space-y-4 text-xs">
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                required
                placeholder="Reason for rejection..."
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRejectModalHouse(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white font-extrabold cursor-pointer">Reject</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHEDULE VISIT MODAL */}
      {scheduleModalHouse && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">Schedule Visit — {scheduleModalHouse.id}</h3>
              <button onClick={() => setScheduleModalHouse(null)} className="p-1.5 rounded-lg text-slate-400 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleScheduleSubmit} className="space-y-3 text-xs">
              <select
                value={visitScheduleForm.engineerId}
                onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, engineerId: e.target.value })}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              >
                {engineers.map((eng) => <option key={eng.id} value={eng.id}>{eng.name}</option>)}
              </select>
              <select
                value={visitScheduleForm.visitType}
                onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, visitType: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              >
                <option value="Construction Inspection">Construction Inspection</option>
                <option value="Progress Verification">Progress Verification</option>
                <option value="Safety Inspection">Safety Inspection</option>
                <option value="Final Inspection">Final Inspection</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={visitScheduleForm.visitDate}
                  onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, visitDate: e.target.value })}
                  required
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
                <input
                  type="text"
                  value={visitScheduleForm.visitTime}
                  onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, visitTime: e.target.value })}
                  required
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>
              <textarea
                value={visitScheduleForm.notes}
                onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, notes: e.target.value })}
                rows={2}
                placeholder="Instructions for engineer..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setScheduleModalHouse(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 text-white font-extrabold cursor-pointer">Schedule Visit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RE-VISIT MODAL */}
      {reVisitModalHouse && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-purple-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-purple-800">Schedule Re-Visit — {reVisitModalHouse.id}</h3>
              <button onClick={() => setReVisitModalHouse(null)} className="p-1.5 rounded-lg text-slate-400 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleReVisitSubmit} className="space-y-3 text-xs">
              <select
                value={reVisitForm.engineerId}
                onChange={(e) => setReVisitForm({ ...reVisitForm, engineerId: e.target.value })}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              >
                {engineers.map((eng) => <option key={eng.id} value={eng.id}>{eng.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={reVisitForm.visitDate}
                  onChange={(e) => setReVisitForm({ ...reVisitForm, visitDate: e.target.value })}
                  required
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
                <input
                  type="text"
                  value={reVisitForm.visitTime}
                  onChange={(e) => setReVisitForm({ ...reVisitForm, visitTime: e.target.value })}
                  required
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>
              <textarea
                value={reVisitForm.reason}
                onChange={(e) => setReVisitForm({ ...reVisitForm, reason: e.target.value })}
                rows={2}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReVisitModalHouse(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-purple-600 text-white font-extrabold cursor-pointer">Confirm Re-Visit</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
