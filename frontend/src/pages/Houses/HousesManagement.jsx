import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { complianceApi, projectsApi, usersApi } from '../../api/endpoints';
import { formatPakPhoneInput, isValidPakPhone, PAK_PHONE_ERROR } from '../../utils/phone';
import { generateDomainPdf } from '../../utils/pdfGenerator';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
import { BilingualLabel, BilingualTitle } from '../../components/common/BilingualLabel';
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
  EyeOff,
  Lock,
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
  FileText,
  ExternalLink,
  Layers,
  ChevronLeft,
  ChevronRight,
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
    showToast,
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
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, districtFilter]);

  const [selectedHouse, setSelectedHouse] = useState(null);
  const [mobileDetails, setMobileDetails] = useState(null);
  const [loadingMobileDetails, setLoadingMobileDetails] = useState(false);
  const [reviewingDocId, setReviewingDocId] = useState(null);
  const [housePhotos, setHousePhotos] = useState([]);
  const [loadingHousePhotos, setLoadingHousePhotos] = useState(false);
  const [photoStageFilter, setPhotoStageFilter] = useState('ALL');
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [failedPhotoKeys, setFailedPhotoKeys] = useState({});
  const photoGalleryRef = useRef(null);

  useEffect(() => {
    let active = true;
    const dbId = selectedHouse?.dbId;
    if (!dbId) {
      setMobileDetails(null);
      setHousePhotos([]);
      setPhotoStageFilter('ALL');
      setLightboxIndex(null);
      setFailedPhotoKeys({});
      return undefined;
    }
    setLoadingMobileDetails(true);
    setLoadingHousePhotos(true);
    setPhotoStageFilter('ALL');
    setLightboxIndex(null);
    setFailedPhotoKeys({});

    Promise.allSettled([
      projectsApi.getMobileDetails(dbId),
      projectsApi.getPhotos(dbId),
    ])
      .then(([mobRes, phoRes]) => {
        if (!active) return;
        setMobileDetails(
          mobRes.status === 'fulfilled' ? (mobRes.value?.data || null) : null
        );
        if (phoRes.status === 'fulfilled') {
          const payload = phoRes.value?.data;
          const list = Array.isArray(payload) ? payload : [];
          setHousePhotos(list);
        } else {
          const fallback = Array.isArray(selectedHouse?.photos)
            ? selectedHouse.photos.map((url, idx) => ({
                id: `fallback-${idx}`,
                image_ref: url,
                milestone_no: selectedHouse?.currentMilestoneNo || 1,
              }))
            : [];
          setHousePhotos(fallback);
        }
      })
      .finally(() => {
        if (active) {
          setLoadingMobileDetails(false);
          setLoadingHousePhotos(false);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedHouse?.dbId]);

  const rawHousePhotos = housePhotos.length > 0
    ? housePhotos
    : (Array.isArray(selectedHouse?.photos)
        ? selectedHouse.photos.map((url, idx) => ({
            id: `summary-${idx}`,
            image_ref: url,
            milestone_no: selectedHouse?.currentMilestoneNo || 1,
          }))
        : []);

  const getPhotoKey = (ph, idx = 0) => ph.id ?? ph.image_ref ?? `idx-${idx}`;

  const resolvedHousePhotos = [...rawHousePhotos]
    .sort((a, b) => {
      const aMirror = String(a.image_ref || '').includes('/mobile-media/image/') ? 1 : 0;
      const bMirror = String(b.image_ref || '').includes('/mobile-media/image/') ? 1 : 0;
      return aMirror - bMirror;
    })
    .filter((ph, idx) => {
      const isStandalone = String(ph.image_ref || '').includes('/mobile-media/image/');
      return !(isStandalone && failedPhotoKeys[getPhotoKey(ph, idx)]);
    });

  const photoStagesAvailable = Array.from(
    new Set(
      resolvedHousePhotos
        .map((ph) => Number(ph.milestone_no))
        .filter((n) => Number.isFinite(n) && n > 0)
    )
  ).sort((a, b) => a - b);

  const filteredHousePhotos = photoStageFilter === 'ALL'
    ? resolvedHousePhotos
    : resolvedHousePhotos.filter((ph) => String(ph.milestone_no) === String(photoStageFilter));

  const heroPhoto = resolvedHousePhotos[0] || null;

  const formatPhotoDate = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('en-PK', {
        timeZone: 'Asia/Karachi',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    } catch (_) {
      return String(iso);
    }
  };

  const handleReviewMobileDoc = async (docId, decision) => {
    if (!selectedHouse?.dbId || !docId) return;
    setReviewingDocId(docId);
    try {
      await projectsApi.reviewMobileDocument(selectedHouse.dbId, docId, { decision });
      const res = await projectsApi.getMobileDetails(selectedHouse.dbId);
      setMobileDetails(res?.data || null);
      if (decision === 'approved') {
        await fetchBackendData();
      }
      showToast(`Document ${decision}.`);
    } catch (err) {
      showToast(err?.response?.data?.message || `Failed to ${decision} document.`, 'error');
    } finally {
      setReviewingDocId(null);
    }
  };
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
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [showOwnerConfirmPassword, setShowOwnerConfirmPassword] = useState(false);
  const EMPTY_AVAILABILITY = { checking: false, checked: false, available: true, message: '' };
  const [ownerCnicStatus, setOwnerCnicStatus] = useState(EMPTY_AVAILABILITY);
  const [ownerPhoneStatus, setOwnerPhoneStatus] = useState(EMPTY_AVAILABILITY);
  const [ownerEmailStatus, setOwnerEmailStatus] = useState(EMPTY_AVAILABILITY);

  const initialAddHouseState = {
    ownerName: '',
    ownerCnic: '',
    ownerPhone: '',
    ownerEmail: '',
    password: '',
    confirmPassword: '',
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

  const runAvailabilityCheck = (isValid, queryParams, setStatus, localConflictMessage) => {
    if (!isAddHouseModalOpen || !isValid) {
      setStatus(EMPTY_AVAILABILITY);
      return undefined;
    }

    let cancelled = false;
    setStatus({ checking: true, checked: false, available: true, message: '' });
    const timer = setTimeout(async () => {
      try {
        const res = await usersApi.checkAvailability(queryParams);
        if (cancelled) return;
        const fieldKey = Object.keys(queryParams)[0];
        const info = res?.data?.[fieldKey];
        if (info?.checked) {
          setStatus({
            checking: false,
            checked: true,
            available: info.available,
            message: info.message,
          });
        } else {
          setStatus(EMPTY_AVAILABILITY);
        }
      } catch {
        if (!cancelled) {
          if (localConflictMessage) {
            setStatus({
              checking: false,
              checked: true,
              available: false,
              message: localConflictMessage,
            });
          } else {
            setStatus(EMPTY_AVAILABILITY);
          }
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  };

  useEffect(() => {
    const rawEmail = (addHouseForm.ownerEmail || '').trim().toLowerCase();
    const isValid = Boolean(rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail));
    return runAvailabilityCheck(isValid, { email: rawEmail }, setOwnerEmailStatus, '');
  }, [isAddHouseModalOpen, addHouseForm.ownerEmail]);

  useEffect(() => {
    const cnicDigits = (addHouseForm.ownerCnic || '').replace(/\D/g, '');
    const isValid = cnicDigits.length === 13;
    const localDup = isValid && houses.some((h) => (h.ownerCnic || '').replace(/\D/g, '') === cnicDigits);
    return runAvailabilityCheck(
      isValid,
      { cnic: addHouseForm.ownerCnic },
      setOwnerCnicStatus,
      localDup ? 'CNIC already registered.' : ''
    );
  }, [isAddHouseModalOpen, addHouseForm.ownerCnic, houses]);

  useEffect(() => {
    const cleanPhone = (addHouseForm.ownerPhone || '').trim();
    const isValid = isValidPakPhone(cleanPhone);
    const localDup = isValid && houses.some((h) => (h.ownerPhone || '').trim() === cleanPhone);
    return runAvailabilityCheck(
      isValid,
      { phone: cleanPhone },
      setOwnerPhoneStatus,
      localDup ? 'Contact phone already registered.' : ''
    );
  }, [isAddHouseModalOpen, addHouseForm.ownerPhone, houses]);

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

  const isRevisitHouse = (h) => h.status === 'Re-Visit' || Boolean(h.reInspectionRequired);

  const tabCounts = {
    ALL: houses.length,
    APPLICATIONS: houses.filter((h) => !isRevisitHouse(h) && !['Approved', 'Under Construction', 'Completed', 'Rejected'].includes(h.status)).length,
    APPROVED: houses.filter((h) => !isRevisitHouse(h) && h.status === 'Approved').length,
    UNDER_CONSTRUCTION: houses.filter((h) => !isRevisitHouse(h) && h.status === 'Under Construction').length,
    REVISIT: houses.filter((h) => isRevisitHouse(h)).length,
    COMPLETED: houses.filter((h) => !isRevisitHouse(h) && h.status === 'Completed').length,
    REJECTED: houses.filter((h) => !isRevisitHouse(h) && h.status === 'Rejected').length,
  };

  const filteredHouses = houses.filter((h) => {
    const isRevisit = isRevisitHouse(h);
    if (activeTab === 'APPLICATIONS' && (isRevisit || ['Approved', 'Under Construction', 'Completed', 'Rejected'].includes(h.status))) return false;
    if (activeTab === 'APPROVED' && (isRevisit || h.status !== 'Approved')) return false;
    if (activeTab === 'UNDER_CONSTRUCTION' && (isRevisit || h.status !== 'Under Construction')) return false;
    if (activeTab === 'REVISIT' && !isRevisit) return false;
    if (activeTab === 'COMPLETED' && (isRevisit || h.status !== 'Completed')) return false;
    if (activeTab === 'REJECTED' && (isRevisit || h.status !== 'Rejected')) return false;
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

  const {
    paginatedItems: paginatedHouses,
    currentPage: safeCurrentPage,
    totalItems: totalFilteredHouses,
  } = paginateItems(filteredHouses, currentPage, DEFAULT_PAGE_SIZE);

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
      showToast('CSV import template downloaded.');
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
      const rows = Array.isArray(data.rows) ? data.rows : [];
      setParsedRows(rows);
      setIgnoredColumns(Array.isArray(data.ignored_columns) ? data.ignored_columns : []);
      showToast(`Parsed ${rows.length} row(s) from ${file.name}.`, 'info');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Could not parse uploaded CSV/Excel file.', 'error');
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
      showToast(`Bulk import completed: ${summary?.successful_count || 0} house(s) added.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Bulk import failed', 'error');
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
    if (rawCnic.length !== 13) {
      errors.ownerCnic = 'CNIC (*) must be 13 digits (XXXXX-XXXXXXX-X).';
    } else if (!ownerCnicStatus.available) {
      errors.ownerCnic = ownerCnicStatus.message || 'CNIC already registered.';
    }
    if (!isValidPakPhone(addHouseForm.ownerPhone)) {
      errors.ownerPhone = PAK_PHONE_ERROR;
    } else if (!ownerPhoneStatus.available) {
      errors.ownerPhone = ownerPhoneStatus.message || 'Contact phone already registered.';
    }
    const cleanEmail = (addHouseForm.ownerEmail || '').trim().toLowerCase();
    if (!cleanEmail || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanEmail)) {
      errors.ownerEmail = 'Valid deliverable Owner Email (*) is required (e.g. name@gmail.com) for Email OTP login.';
    } else if (!ownerEmailStatus.available) {
      errors.ownerEmail = ownerEmailStatus.message || 'This email is already taken.';
    }
    const pwd = addHouseForm.password || '';
    if (pwd.length < 8 || !/[A-Z]/.test(pwd) || !/\d/.test(pwd) || !/[^A-Za-z0-9]/.test(pwd)) {
      errors.password = 'Password (*) must be 8+ chars with 1 uppercase, 1 digit, and 1 special character.';
    }
    if (addHouseForm.confirmPassword !== pwd) {
      errors.confirmPassword = 'Confirm Password (*) must match Password.';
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
      setShowOwnerPassword(false);
      setShowOwnerConfirmPassword(false);
      setOwnerCnicStatus(EMPTY_AVAILABILITY);
      setOwnerPhoneStatus(EMPTY_AVAILABILITY);
      setOwnerEmailStatus(EMPTY_AVAILABILITY);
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

  const translateProjectType = (val) => {
    if (!isRTL) return val;
    const map = {
      'Vacant Plot': 'خالی پلاٹ',
      'Under Construction': 'زیر تعمیر',
      'Completed Home': 'مکمل گھر',
      'Completed': 'مکمل گھر',
    };
    return map[val] || val;
  };

  const translatePhase = (val) => {
    if (!isRTL) return val;
    const map = {
      'Foundation': 'بنیاد',
      'Plinth': 'پلنتھ',
      'Superstructure': 'سپر اسٹرکچر',
      'Roof': 'چھت',
      'Finishing': 'تکمیل / فنشنگ',
      'Completed': 'مکمل',
    };
    return map[val] || val;
  };

  const translateHouseStatus = (val) => {
    if (!isRTL) return val;
    const map = {
      'Pending': 'زیر التواء',
      'Approved': 'منظور شدہ',
      'In Progress': 'جاری ہے',
      'Under Construction': 'زیر تعمیر',
      'Re-Visit': 'دوبارہ معائنہ',
      'Re-Visit Required': 'دوبارہ معائنہ',
      'Completed': 'مکمل شدہ',
      'Rejected': 'مسترد شدہ',
    };
    return map[val] || val;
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
      {/* Executive Header Strip */}
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">
            {isRTL ? 'مکانات و درخواستوں کا انتظام' : 'Houses & Beneficiary Management'}
          </h1>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {isRTL
              ? 'تمام 10 ڈویژنز اور 41 اضلاع میں اے سی اے جی مکانات کی رجسٹریشن، انجینئر تفویض اور تعمیراتی تعمیل'
              : 'Manage ACAG house registrations, field engineer assignments, compliance statuses, and 15-milestone progress across 10 divisions'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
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
            className="px-3.5 py-1.5 rounded-md bg-[#0F6B3E] hover:bg-[#00512C] border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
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
            className="px-3 py-1.5 rounded-md bg-white hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>{isRTL ? 'ایکسل / سی ایس وی اپ لوڈ' : 'Upload CSV / Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              generateDomainPdf({ domain: 'CONSTRUCTION', houses: filteredHouses, districtFilter: districtFilter === 'ALL' ? 'All Districts' : districtFilter });
              showToast('Houses construction report PDF generated.');
            }}
            className="px-3 py-1.5 rounded-md bg-[#0F6B3E] hover:bg-[#0F6B3E]/80 border border-white/20 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#95E9B0]" />
            <span>{isRTL ? 'پی ڈی ایف ایکسپورٹ' : 'Export PDF'}</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#BFC9BE]">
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
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition flex items-center gap-2 cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-[#00512C] text-white'
                  : 'bg-white border border-[#BFC9BE] text-[#3F4941] hover:bg-[#FBF9F8]'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ltr-isolate ${isActive ? 'bg-white/20 text-white' : 'bg-[#FBF9F8] text-[#3F4941]'}`}>
                {tabCounts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & District Filter */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
        <div className="relative w-full sm:w-80">
          <Search className={`h-4 w-4 text-[#6F7A70] absolute ${isRTL ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 pointer-events-none`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'مکان، مالک، شناختی کارڈ، انجینئر تلاش کریں...' : 'Search by House ID, owner, CNIC, engineer...'}
            className={`w-full ${isRTL ? 'pr-9 pl-8 text-right' : 'pl-9 pr-8'} py-2 text-xs bg-white border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D]`}
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <Filter className="h-3.5 w-3.5 text-[#00512C]" />
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className={`${isRTL ? 'pr-3 pl-8 text-right' : 'pl-3 pr-8'} py-2 text-xs bg-white border border-[#BFC9BE] rounded-md text-[#111C2D] font-semibold focus:ring-2 focus:ring-[#00512C] cursor-pointer`}
          >
            <option value="ALL">{isRTL ? 'تمام 41 اضلاع' : 'All 41 Punjab Districts'}</option>
            {districtsList.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Houses Table */}
      <div className="bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] overflow-hidden">
        <div className="overflow-x-auto w-full min-w-0">
          <table className="w-full table-auto border-collapse text-xs min-w-[900px]">
            <thead>
              <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                <th className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان نمبر و قسم' : 'House ID & Type'}</th>
                <th className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مالک کی تفصیل' : 'Owner Info'}</th>
                <th className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'ڈویژن و ضلع' : 'Location'}</th>
                <th className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'انجینئر' : 'Assigned Engineer'}</th>
                <th className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مرحلہ و پیش رفت' : 'Milestone Progress'}</th>
                <th className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تعمیل (P / E / Q)' : 'Compliance (P/E/Q)'}</th>
                <th className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'حیثیت' : 'Status'}</th>
                <th className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائیاں' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEFF]">
              {paginatedHouses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#6F7A70]">
                    {isRTL ? 'ڈیٹا بیس میں ابھی کوئی مکان رجسٹرڈ نہیں۔' : 'No houses found matching filters.'}
                  </td>
                </tr>
              ) : (
                paginatedHouses.map((h) => (
                  <tr key={h.id} className={`h-[44px] hover:bg-[#F0F3FF] transition align-middle ${highlightId === h.id ? 'bg-[#F0F3FF] ring-2 ring-[#00512C]' : ''}`}>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-bold text-[#00512C] ltr-isolate">{h.id}</div>
                      <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F0F3FF] text-[#3F4941] border border-[#E8EEFF]">
                        {translateProjectType(h.projectTypeLabel)}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-semibold text-[#111C2D]">{h.ownerName}</div>
                      <div className="text-[11px] text-[#3F4941] font-mono tabular-nums ltr-isolate">{h.ownerCnic}</div>
                      <div className="text-[10.5px] text-[#6F7A70] font-mono tabular-nums ltr-isolate">{h.ownerPhone}</div>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-semibold text-[#111C2D]">{h.district}</div>
                      <div className="text-[11px] text-[#6F7A70] truncate max-w-[155px]" title={`${h.division} • ${h.tehsil}`}>{h.division} • {h.tehsil}</div>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {h.engineerName !== 'Unassigned' ? (
                        <div className="flex items-center gap-1.5">
                          <HardHat className="h-3.5 w-3.5 text-[#00512C] shrink-0" />
                          <span className="font-semibold text-[#111C2D]">{h.engineerName}</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setAssignEngineerModalHouse(h);
                            setSelectedEngineerId(engineers[0]?.id || '');
                          }}
                          className="px-2 py-0.5 rounded bg-[#FFDCBD] text-[#895000] border border-[#FCD34D] text-[10.5px] font-semibold hover:bg-amber-200 cursor-pointer"
                        >
                          {isRTL ? '+ انجینئر تفویض کریں' : '+ Assign Engineer'}
                        </button>
                      )}
                    </td>

                    <td className="py-2.5 px-3 min-w-[130px] whitespace-nowrap">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#111C2D] mb-1">
                        <span className="truncate max-w-[95px]">{translatePhase(h.phase)}</span>
                        <span className="font-mono ltr-isolate">{h.progressPct}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#E8EEFF] rounded-full overflow-hidden">
                        <div
                          style={{ width: `${h.progressPct}%` }}
                          className={`h-full rounded-full ${h.progressPct === 100 ? 'bg-[#0F6B3E]' : h.progressPct > 50 ? 'bg-[#2563EB]' : 'bg-[#895000]'}`}
                        />
                      </div>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {compliancePill('P', 'Plans Status', h.plansStatus)}
                        {compliancePill('E', 'Environment Status', h.environmentStatus)}
                        {compliancePill('Q', 'Quality Status', h.qualityStatus)}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          h.status === 'Completed'
                            ? 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]'
                            : h.status === 'Under Construction'
                            ? 'bg-[#D7E3F9] text-[#535F71] border-[#D7E3F9]'
                            : h.status === 'Re-Visit' || h.reInspectionRequired
                            ? 'bg-[#FFDCBD] text-[#895000] border-[#FCD34D]'
                            : h.status === 'Approved'
                            ? 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]'
                            : h.status === 'Rejected'
                            ? 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35'
                            : 'bg-[#F0F3FF] text-[#3F4941] border-[#BFC9BE]'
                        }`}
                      >
                        {translateHouseStatus(h.status)}
                      </span>
                    </td>

                    <td className={`py-2.5 px-3 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                      <div className={`flex items-center ${isRTL ? 'justify-start' : 'justify-end'} gap-1.5`}>
                        <button
                          onClick={() => setSelectedHouse(h)}
                          className="p-1.5 rounded-md bg-white border border-[#BFC9BE] text-[#3F4941] hover:text-[#00512C] hover:border-[#00512C] hover:bg-[#F0F3FF] transition cursor-pointer"
                          title="View 360° House Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            setSelectedHouse(h);
                            setTimeout(() => {
                              photoGalleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }, 180);
                          }}
                          className="px-1.5 py-1 rounded-md bg-white border border-[#BFC9BE] text-[#3F4941] hover:text-[#00512C] hover:border-[#00512C] hover:bg-[#F0F3FF] transition cursor-pointer inline-flex items-center gap-1 text-[10.5px] font-semibold"
                          title={`View All House Photos (${Array.isArray(h.photos) ? h.photos.length : 0})`}
                        >
                          <Camera className="h-3.5 w-3.5" />
                          {Array.isArray(h.photos) && h.photos.length > 0 && (
                            <span>{h.photos.length}</span>
                          )}
                        </button>

                        {h.status === 'Pending' && (
                          <>
                            <button
                              onClick={() => approveHouse(h.id)}
                              className="p-1.5 rounded-md bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0] hover:bg-emerald-200 transition cursor-pointer"
                              title="Approve Application"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setRejectModalHouse(h)}
                              className="p-1.5 rounded-md bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/35 hover:bg-red-200 transition cursor-pointer"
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
                          className="p-1.5 rounded-md bg-white border border-[#BFC9BE] text-[#3F4941] hover:text-[#2563EB] hover:bg-[#D7E3F9]/50 transition cursor-pointer"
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
                          className="p-1.5 rounded-md bg-white border border-[#BFC9BE] text-[#3F4941] hover:text-[#00512C] hover:bg-[#F0F3FF] transition cursor-pointer"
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
                            className="px-2 py-1 rounded-md bg-[#FFDCBD] text-[#895000] border border-[#FCD34D] hover:bg-amber-200 text-[10.5px] font-semibold cursor-pointer flex items-center gap-1"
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
        <TablePagination
          totalItems={totalFilteredHouses}
          currentPage={safeCurrentPage}
          onPageChange={setCurrentPage}
          isRTL={isRTL}
          itemLabel="houses"
        />
      </div>

      {/* MODAL: 360° HOUSE DETAILS */}
      {selectedHouse && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E] shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-md bg-[#0F6B3E] border border-white/20 text-white flex items-center justify-center shrink-0">
                  <Home className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-bold text-white">{selectedHouse.id}</h2>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/15 text-white border border-white/20">
                      {selectedHouse.status}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#D7E3F9] text-[#535F71]">
                      {selectedHouse.projectTypeLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#95E9B0]">{selectedHouse.address}</p>
                </div>
              </div>
              <button onClick={() => setSelectedHouse(null)} className="p-1.5 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5">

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
              <div className="p-3 bg-[#F0F3FF] rounded-lg border border-[#E8EEFF]">
                <span className="text-[10px] text-[#6F7A70] font-bold uppercase">Assigned Engineer</span>
                <div className="font-bold text-[#111C2D] mt-0.5 truncate">{selectedHouse.engineerName}</div>
                <div className="text-[10px] text-[#00512C] font-semibold">Field Officer</div>
              </div>
            </div>

            {/* Real Photo & GIS Telemetry */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 h-48 flex items-center justify-center group">
                {heroPhoto && !failedPhotoKeys[getPhotoKey(heroPhoto, 0)] ? (
                  <>
                    <img
                      src={heroPhoto.image_ref}
                      alt="Site Evidence"
                      onError={() =>
                        setFailedPhotoKeys((prev) => ({ ...prev, [getPhotoKey(heroPhoto, 0)]: true }))
                      }
                      onClick={() => {
                        setPhotoStageFilter('ALL');
                        setLightboxIndex(0);
                      }}
                      className="w-full h-full object-cover cursor-pointer group-hover:scale-[1.02] transition"
                    />
                    <button
                      type="button"
                      onClick={() => photoGalleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-[10.5px] font-bold flex items-center gap-1.5 cursor-pointer shadow"
                    >
                      <Camera className="h-3.5 w-3.5 text-[#95E9B0]" />
                      <span>All Photos ({resolvedHousePhotos.length})</span>
                    </button>
                  </>
                ) : (
                  <div className="text-center text-slate-400 text-xs flex flex-col items-center gap-1.5 px-3">
                    <Camera className="h-7 w-7 text-slate-300" />
                    <span>
                      {heroPhoto
                        ? (isRTL ? 'تصویر کا پیش نظارہ دستیاب نہیں ہے' : 'Preview unavailable — image could not be loaded')
                        : (isRTL ? 'ابھی تک سائٹ کی کوئی تصویر اپ لوڈ نہیں ہوئی' : 'No site inspection photo uploaded yet')}
                    </span>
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
                    <span className="text-[#6F7A70]">GPS Coordinates:</span>
                    <span className="font-mono font-bold text-[#00512C]">{selectedHouse.lat}, {selectedHouse.lng}</span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500">Plans / Env / Quality:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{selectedHouse.plansStatus} / {selectedHouse.environmentStatus} / {selectedHouse.qualityStatus}</span>
                      {selectedHouse.plansStatus !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await complianceApi.updateStatus(selectedHouse.dbId, { plans_status: 'COMPLETED' });
                              setSelectedHouse({ ...selectedHouse, plansStatus: 'COMPLETED' });
                              await fetchBackendData();
                              showToast(`Plans approved (P) for ${selectedHouse.id}.`);
                            } catch (err) {
                              showToast(err?.response?.data?.message || 'Failed to approve plans.', 'error');
                            }
                          }}
                          className="px-2 py-0.5 rounded bg-[#00512C] hover:bg-[#0F6B3E] text-white text-[10px] font-bold transition cursor-pointer"
                        >
                          Approve Plans (P)
                        </button>
                      )}
                    </div>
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

            {/* ALL HOUSE IMAGES GALLERY (STAGE + MOBILE APP PHOTOS) */}
            <div
              ref={photoGalleryRef}
              className="p-4 rounded-2xl bg-[#F0F3FF] border border-[#BFC9BE] space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-black text-[#00512C] flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                  <Camera className="h-3.5 w-3.5" />
                  <span>
                    {isRTL
                      ? `مکان کی تمام تصاویر (${resolvedHousePhotos.length})`
                      : `All House Photos (${resolvedHousePhotos.length})`}
                  </span>
                </h4>
                {photoStagesAvailable.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPhotoStageFilter('ALL')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                        photoStageFilter === 'ALL'
                          ? 'bg-[#00512C] text-white'
                          : 'bg-white text-[#3F4941] border border-[#BFC9BE] hover:bg-slate-50'
                      }`}
                    >
                      All ({resolvedHousePhotos.length})
                    </button>
                    {photoStagesAvailable.map((stageNo) => (
                      <button
                        key={stageNo}
                        type="button"
                        onClick={() => setPhotoStageFilter(String(stageNo))}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                          String(photoStageFilter) === String(stageNo)
                            ? 'bg-[#00512C] text-white'
                            : 'bg-white text-[#3F4941] border border-[#BFC9BE] hover:bg-slate-50'
                        }`}
                      >
                        Stage {stageNo}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {loadingHousePhotos && resolvedHousePhotos.length === 0 ? (
                <div className="text-[11px] text-[#3F4941] py-3">Loading house photos...</div>
              ) : filteredHousePhotos.length === 0 ? (
                <div className="p-4 rounded-xl bg-white border border-[#E8EEFF] text-center text-[#6F7A70] text-[11px]">
                  {isRTL ? 'اس مکان کے لیے کوئی تصویر موجود نہیں' : 'No site photos uploaded from the mobile app yet.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {filteredHousePhotos.map((ph, idx) => {
                    const pKey = getPhotoKey(ph, idx);
                    const isFailed = Boolean(failedPhotoKeys[pKey]);
                    const isStandalone = String(ph.image_ref || '').includes('/mobile-media/image/');
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="group text-left rounded-xl overflow-hidden bg-white border border-[#E8EEFF] hover:border-[#00512C] hover:shadow-md transition cursor-pointer flex flex-col"
                      >
                        <div className="relative h-28 w-full bg-slate-100 overflow-hidden flex items-center justify-center">
                          {isFailed ? (
                            <div className="flex flex-col items-center gap-1 text-slate-400 text-[10px] px-2 text-center">
                              <Camera className="h-5 w-5 text-slate-300" />
                              <span>Preview unavailable</span>
                            </div>
                          ) : (
                            <img
                              src={ph.image_ref}
                              alt={`Stage ${ph.milestone_no || ''}`}
                              onError={() =>
                                setFailedPhotoKeys((prev) => ({ ...prev, [pKey]: true }))
                              }
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                            />
                          )}
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9.5px] font-bold">
                            {isStandalone ? 'App Photo' : `Stage ${ph.milestone_no || '-'}`}
                          </span>
                        </div>
                        <div className="p-2 space-y-0.5">
                          <div className="text-[10px] font-bold text-[#111C2D] truncate">
                            {ph.uploaded_by_name || selectedHouse.engineerName || 'Field Upload'}
                          </div>
                          {ph.captured_at && (
                            <div className="text-[9.5px] text-[#6F7A70] truncate">
                              {formatPhotoDate(ph.captured_at)}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* MODULE 01-03 PLANNING & BOQ SUMMARY + MOBILE DOCUMENTS + OWNER FEEDBACK */}
            <div className="space-y-3">
              {loadingMobileDetails ? (
                <div className="p-3 rounded-xl bg-[#F0F3FF] border border-[#BFC9BE] text-xs text-[#3F4941]">
                  Loading mobile Module 01–03 planning, BoQ &amp; documents...
                </div>
              ) : mobileDetails ? (
                <>
                  {/* Module 01-03 Planning, Structural & BoQ */}
                  {(mobileDetails.module01?.plot ||
                    mobileDetails.module01?.rooms ||
                    mobileDetails.module01?.selected_floor_plan ||
                    mobileDetails.module01?.selected_elevation ||
                    mobileDetails.module02?.soil ||
                    mobileDetails.module02?.foundation ||
                    mobileDetails.module02?.structural_frame ||
                    mobileDetails.module03) && (
                    <div className="p-4 rounded-2xl bg-[#F0F3FF] border border-[#BFC9BE] space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <h4 className="font-black text-[#00512C] flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                          <Layers className="h-3.5 w-3.5" />
                          Mobile App Planning, Structural &amp; BoQ (Modules 01–03)
                        </h4>
                        <span className="text-[11px] font-bold text-[#3F4941]">
                          {mobileDetails.module02?.stories || selectedHouse.floors || 1}-Storey &bull;{' '}
                          {mobileDetails.module01?.plot?.total_area || selectedHouse.coveredArea || 800} sq.ft
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div className="p-3 rounded-xl bg-white border border-[#E8EEFF] space-y-1">
                          <div className="font-bold text-[#111C2D] mb-1">Module 01–02 Specs</div>
                          {mobileDetails.module01?.plot && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#6F7A70]">Plot Size:</span>
                              <span className="font-semibold">
                                {mobileDetails.module01.plot.length} &times; {mobileDetails.module01.plot.width}{' '}
                                {mobileDetails.module01.plot.unit} ({mobileDetails.module01.plot.geographic_zone})
                              </span>
                            </div>
                          )}
                          {mobileDetails.module01?.rooms && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#6F7A70]">Rooms:</span>
                              <span className="font-semibold">
                                {mobileDetails.module01.rooms.bedrooms || 0} Bed &bull;{' '}
                                {mobileDetails.module01.rooms.bathrooms || 0} Bath &bull;{' '}
                                {mobileDetails.module01.rooms.kitchens || 0} Kitchen
                              </span>
                            </div>
                          )}
                          {mobileDetails.module01?.selected_floor_plan && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#6F7A70]">Floor Plan:</span>
                              <span className="font-semibold">{mobileDetails.module01.selected_floor_plan.title}</span>
                            </div>
                          )}
                          {mobileDetails.module01?.selected_elevation && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#6F7A70]">Elevation Style:</span>
                              <span className="font-semibold">{mobileDetails.module01.selected_elevation.title}</span>
                            </div>
                          )}
                          {mobileDetails.module02?.soil && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#6F7A70]">Soil Type:</span>
                              <span className="font-semibold">
                                {mobileDetails.module02.soil.soil_type || 'Tested'}
                                {mobileDetails.module02.soil.bearing_capacity_kn_m2
                                  ? ` (${mobileDetails.module02.soil.bearing_capacity_kn_m2} kN/m²)`
                                  : ''}
                              </span>
                            </div>
                          )}
                          {mobileDetails.module02?.structural_frame && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#6F7A70]">Structural Frame:</span>
                              <span className="font-semibold">{mobileDetails.module02.structural_frame}</span>
                            </div>
                          )}
                          {mobileDetails.module02?.foundation?.confirmed && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[#6F7A70]">Foundation Drawing:</span>
                              <span className="font-bold text-[#0F6B3E]">Confirmed</span>
                            </div>
                          )}
                        </div>

                        {mobileDetails.module03 && (
                          <div className="p-3 rounded-xl bg-white border border-[#E8EEFF] space-y-1">
                            <div className="flex justify-between items-center mb-1">
                              <span className="font-bold text-[#111C2D]">Module 03 — BoQ Estimate</span>
                              <span className="font-extrabold text-[#00512C]">
                                PKR {Number(mobileDetails.module03.estimated_total_pkr || 0).toLocaleString()}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#6F7A70]">Bricks:</span>
                              <span className="font-semibold">
                                {Number(mobileDetails.module03.bricks_qty || 0).toLocaleString()} Nos.
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#6F7A70]">Cement:</span>
                              <span className="font-semibold">
                                {Number(mobileDetails.module03.cement_bags || 0).toLocaleString()} Bags
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#6F7A70]">Steel (Sarya):</span>
                              <span className="font-semibold">{mobileDetails.module03.steel_tons || 0} Tons</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#6F7A70]">Sand (Ravi):</span>
                              <span className="font-semibold">
                                {Number(mobileDetails.module03.sand_units || 0).toLocaleString()} Cft
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Mobile Uploaded Documents */}
                  {Array.isArray(mobileDetails.documents) && mobileDetails.documents.length > 0 && (
                    <div className="p-4 rounded-2xl bg-[#F0F3FF] border border-[#BFC9BE] space-y-2 text-xs">
                      <h4 className="font-black text-[#00512C] flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                        <FileText className="h-3.5 w-3.5" />
                        Mobile Submitted Documents ({mobileDetails.documents.length})
                      </h4>
                      <div className="space-y-1.5">
                        {mobileDetails.documents.map((doc) => (
                          <div
                            key={doc.id}
                            className="p-2.5 rounded-xl bg-white border border-[#E8EEFF] flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#111C2D] truncate">{doc.title}</span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    doc.status === 'approved'
                                      ? 'bg-[#A1F5BB] text-[#0F6B3E]'
                                      : doc.status === 'rejected'
                                      ? 'bg-[#FFDAD6] text-[#BA1A1A]'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {doc.status}
                                </span>
                              </div>
                              {doc.notes && <p className="text-[11px] text-[#3F4941] truncate mt-0.5">{doc.notes}</p>}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {Array.isArray(doc.file_urls) &&
                                doc.file_urls.map((url, fIdx) => (
                                  <a
                                    key={fIdx}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 rounded border border-[#BFC9BE] text-[#111C2D] hover:bg-[#F0F3FF] text-[10px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                    File {doc.file_urls.length > 1 ? fIdx + 1 : ''}
                                  </a>
                                ))}
                              {doc.status !== 'approved' && (
                                <button
                                  type="button"
                                  disabled={reviewingDocId === doc.id}
                                  onClick={() => handleReviewMobileDoc(doc.id, 'approved')}
                                  className="px-2 py-1 rounded bg-[#00512C] hover:bg-[#0F6B3E] text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  Approve
                                </button>
                              )}
                              {doc.status !== 'rejected' && (
                                <button
                                  type="button"
                                  disabled={reviewingDocId === doc.id}
                                  onClick={() => handleReviewMobileDoc(doc.id, 'rejected')}
                                  className="px-2 py-1 rounded bg-[#BA1A1A] hover:bg-red-800 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Homeowner Written Feedback */}
                  {mobileDetails.owner_feedback && (
                    <div className="p-3.5 rounded-2xl bg-[#F0F3FF] border border-[#95E9B0] text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-[#00512C] uppercase tracking-wide text-[11px]">
                          Homeowner Feedback (Mobile App)
                        </span>
                        <div className="flex items-center gap-2">
                          {mobileDetails.owner_feedback.category && (
                            <span className="px-2 py-0.5 rounded bg-white text-[#3F4941] font-semibold text-[10px]">
                              {mobileDetails.owner_feedback.category}
                            </span>
                          )}
                          {mobileDetails.owner_feedback.rating && (
                            <span className="font-extrabold text-[#00512C]">
                              ★ {mobileDetails.owner_feedback.rating} / 5
                            </span>
                          )}
                        </div>
                      </div>
                      {mobileDetails.owner_feedback.comments && (
                        <p className="text-[#111C2D] leading-relaxed">
                          &ldquo;{mobileDetails.owner_feedback.comments}&rdquo;
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : null}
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
                  className="px-4 py-2 rounded-lg bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-bold cursor-pointer"
                >
                  {isRTL ? 'منظور کریں' : 'Approve Application'}
                </button>
              )}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD HOUSE (STRICTLY ADMIN REGISTRATION FIELDS ONLY) */}
      {isAddHouseModalOpen && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl max-w-3xl w-full border border-[#BFC9BE] shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E] flex items-start justify-between gap-4 shrink-0">
              <BilingualTitle
                en="Register New ACAG House"
                ur="نیا گھر رجسٹر کریں"
                enClassName="text-base font-bold text-white"
                urClassName="text-sm font-semibold text-[#95E9B0]"
                subtitle="Admin registration only — Plot planning (single-storey, max 800 sq.ft) & milestone progress are captured in the Field Mobile App"
              />
              <button onClick={() => setIsAddHouseModalOpen(false)} className="p-1.5 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer shrink-0">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 bg-[#F0F3FF] border-b border-[#BFC9BE] text-xs font-semibold shrink-0">
              {[
                { id: 'BASIC', en: '1. Owner & Address *', ur: 'مالک اور پتہ', icon: Users, done: step1Saved },
                { id: 'LOCATION', en: '2. Project Type & GPS *', ur: 'قسم اور لوکیشن', icon: MapPin, done: step2Saved },
                { id: 'ENGINEER', en: '3. Field Engineer', ur: 'فیلڈ انجینئر', icon: HardHat, done: false },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = addHouseTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSwitchAddHouseTab(tab.id)}
                    className={`px-3 py-2 rounded-md transition flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#00512C] text-white'
                        : tab.done
                        ? 'bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]'
                        : 'text-[#3F4941] bg-white border border-[#E8EEFF] hover:bg-[#FBF9F8]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{tab.en}</span>
                    </span>
                    <span dir="rtl" className={`text-[11px] font-semibold shrink-0 ${active ? 'text-[#95E9B0]' : 'text-[#6F7A70]'}`}>
                      {tab.ur}
                    </span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleAddHouseSubmit} noValidate className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs">
              {Object.keys(formErrors).length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {Object.values(formErrors).filter(Boolean).map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                </div>
              )}

              {addHouseTab === 'BASIC' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <BilingualLabel en="Owner Name" ur="مالک کا نام" required />
                      <input
                        type="text"
                        value={addHouseForm.ownerName}
                        onChange={(e) => {
                          setAddHouseForm({ ...addHouseForm, ownerName: e.target.value });
                          if (formErrors.ownerName) setFormErrors((prev) => ({ ...prev, ownerName: '' }));
                        }}
                        className={`w-full px-3 py-2 border rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${formErrors.ownerName ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                      />
                    </div>
                    <div>
                      <BilingualLabel en="CNIC" ur="شناختی کارڈ" required />
                      <input
                        type="text"
                        value={addHouseForm.ownerCnic}
                        onChange={(e) => handleCnicChange(e.target.value)}
                        placeholder="35202-1234567-1"
                        maxLength={15}
                        className={`w-full px-3 py-2 border rounded-lg font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${
                          formErrors.ownerCnic || (ownerCnicStatus.checked && !ownerCnicStatus.available)
                            ? 'border-[#BA1A1A] bg-[#FFDAD6]/40'
                            : ownerCnicStatus.checked && ownerCnicStatus.available
                            ? 'border-[#0F6B3E] bg-white'
                            : 'bg-white border-[#BFC9BE]'
                        }`}
                      />
                      {ownerCnicStatus.checking && (
                        <p className="mt-1 text-[10.5px] text-[#6F7A70]">Checking CNIC...</p>
                      )}
                      {!ownerCnicStatus.checking && ownerCnicStatus.checked && (
                        <p className={`mt-1 text-[10.5px] font-semibold ${ownerCnicStatus.available ? 'text-[#0F6B3E]' : 'text-[#BA1A1A]'}`}>
                          {ownerCnicStatus.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <BilingualLabel en="Contact Phone" ur="فون نمبر" required />
                      <input
                        type="text"
                        value={addHouseForm.ownerPhone}
                        onChange={(e) => {
                          setAddHouseForm({ ...addHouseForm, ownerPhone: formatPakPhoneInput(e.target.value) });
                          if (formErrors.ownerPhone) setFormErrors((prev) => ({ ...prev, ownerPhone: '' }));
                        }}
                        maxLength={13}
                        placeholder="+923001234567"
                        className={`w-full px-3 py-2 border rounded-lg font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${
                          formErrors.ownerPhone || (ownerPhoneStatus.checked && !ownerPhoneStatus.available)
                            ? 'border-[#BA1A1A] bg-[#FFDAD6]/40'
                            : ownerPhoneStatus.checked && ownerPhoneStatus.available
                            ? 'border-[#0F6B3E] bg-white'
                            : 'bg-white border-[#BFC9BE]'
                        }`}
                      />
                      {ownerPhoneStatus.checking && (
                        <p className="mt-1 text-[10.5px] text-[#6F7A70]">Checking contact phone...</p>
                      )}
                      {!ownerPhoneStatus.checking && ownerPhoneStatus.checked && (
                        <p className={`mt-1 text-[10.5px] font-semibold ${ownerPhoneStatus.available ? 'text-[#0F6B3E]' : 'text-[#BA1A1A]'}`}>
                          {ownerPhoneStatus.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <BilingualLabel en="Email" ur="مالک کا ای میل" required />
                      <input
                        type="email"
                        placeholder="owner@gmail.com"
                        value={addHouseForm.ownerEmail}
                        onChange={(e) => {
                          setAddHouseForm({ ...addHouseForm, ownerEmail: e.target.value });
                          if (formErrors.ownerEmail) setFormErrors((prev) => ({ ...prev, ownerEmail: '' }));
                        }}
                        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${
                          formErrors.ownerEmail || (ownerEmailStatus.checked && !ownerEmailStatus.available)
                            ? 'border-[#BA1A1A] bg-[#FFDAD6]/40'
                            : ownerEmailStatus.checked && ownerEmailStatus.available
                            ? 'border-[#0F6B3E] bg-white'
                            : 'bg-white border-[#BFC9BE]'
                        }`}
                      />
                      {ownerEmailStatus.checking && (
                        <p className="mt-1 text-[10.5px] text-[#6F7A70]">Checking availability...</p>
                      )}
                      {!ownerEmailStatus.checking && ownerEmailStatus.checked && (
                        <p className={`mt-1 text-[10.5px] font-semibold ${ownerEmailStatus.available ? 'text-[#0F6B3E]' : 'text-[#BA1A1A]'}`}>
                          {ownerEmailStatus.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <BilingualLabel en="Account Password" ur="پاس ورڈ" required />
                      <div className="relative">
                        <Lock className="h-3.5 w-3.5 text-[#6F7A70] absolute left-3 top-2.5 pointer-events-none" />
                        <input
                          type={showOwnerPassword ? 'text' : 'password'}
                          placeholder="Enter password"
                          value={addHouseForm.password}
                          onChange={(e) => {
                            setAddHouseForm({ ...addHouseForm, password: e.target.value });
                            if (formErrors.password) setFormErrors((prev) => ({ ...prev, password: '' }));
                          }}
                          className={`w-full pl-8 pr-9 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${
                            formErrors.password ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowOwnerPassword((prev) => !prev)}
                          aria-label={showOwnerPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-2 text-[#6F7A70] hover:text-[#00512C] cursor-pointer"
                        >
                          {showOwnerPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                        <span className={(addHouseForm.password || '').length >= 8 ? 'text-[#0F6B3E]' : 'text-[#6F7A70]'}>8+ chars</span>
                        <span className="text-[#BFC9BE]">•</span>
                        <span className={/[A-Z]/.test(addHouseForm.password || '') ? 'text-[#0F6B3E]' : 'text-[#6F7A70]'}>1 Capital</span>
                        <span className="text-[#BFC9BE]">•</span>
                        <span className={/\d/.test(addHouseForm.password || '') ? 'text-[#0F6B3E]' : 'text-[#6F7A70]'}>1 Digit</span>
                        <span className="text-[#BFC9BE]">•</span>
                        <span className={/[^A-Za-z0-9]/.test(addHouseForm.password || '') ? 'text-[#0F6B3E]' : 'text-[#6F7A70]'}>1 Special</span>
                      </div>
                    </div>
                    <div>
                      <BilingualLabel en="Confirm Password" ur="تصدیق پاس ورڈ" required />
                      <div className="relative">
                        <Lock className="h-3.5 w-3.5 text-[#6F7A70] absolute left-3 top-2.5 pointer-events-none" />
                        <input
                          type={showOwnerConfirmPassword ? 'text' : 'password'}
                          placeholder="Confirm password"
                          value={addHouseForm.confirmPassword}
                          onChange={(e) => {
                            setAddHouseForm({ ...addHouseForm, confirmPassword: e.target.value });
                            if (formErrors.confirmPassword) setFormErrors((prev) => ({ ...prev, confirmPassword: '' }));
                          }}
                          className={`w-full pl-8 pr-9 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${
                            formErrors.confirmPassword
                              ? 'border-[#BA1A1A] bg-[#FFDAD6]/40'
                              : addHouseForm.confirmPassword
                              ? addHouseForm.confirmPassword === addHouseForm.password
                                ? 'border-[#0F6B3E] bg-white'
                                : 'border-[#BA1A1A] bg-white'
                              : 'bg-white border-[#BFC9BE]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowOwnerConfirmPassword((prev) => !prev)}
                          aria-label={showOwnerConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          className="absolute right-2.5 top-2 text-[#6F7A70] hover:text-[#00512C] cursor-pointer"
                        >
                          {showOwnerConfirmPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      {addHouseForm.confirmPassword && (
                        <p className={`mt-1 text-[10px] font-semibold ${addHouseForm.confirmPassword === addHouseForm.password ? 'text-[#0F6B3E]' : 'text-[#BA1A1A]'}`}>
                          {addHouseForm.confirmPassword === addHouseForm.password ? 'Passwords match.' : 'Passwords do not match.'}
                        </p>
                      )}
                    </div>
                    <div>
                      <BilingualLabel en="Division (All 10)" ur="ڈویژن" required />
                      <select
                        value={addHouseForm.division}
                        onChange={(e) => handleDivisionChange(e.target.value)}
                        className={`w-full px-3 py-2 border rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${formErrors.division ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                      >
                        {PUNJAB_DIVISIONS.map((div) => <option key={div} value={div}>{div}</option>)}
                      </select>
                    </div>
                    <div>
                      <BilingualLabel en="District (All 41)" ur="ضلع" required />
                      <select
                        value={addHouseForm.district}
                        onChange={(e) => handleDistrictChange(e.target.value)}
                        className={`w-full px-3 py-2 border rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${formErrors.district ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                      >
                        {(DIVISION_DISTRICTS[addHouseForm.division] || ALL_PUNJAB_DISTRICTS).map((dist) => (
                          <option key={dist} value={dist}>{dist}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <BilingualLabel en="Tehsil" ur="تحصیل" />
                      <input
                        type="text"
                        value={addHouseForm.tehsil}
                        onChange={(e) => setAddHouseForm({ ...addHouseForm, tehsil: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                      />
                    </div>
                    <div>
                      <BilingualLabel en="Union Council (UC)" ur="یونین کونسل" />
                      <input
                        type="text"
                        value={addHouseForm.unionCouncil}
                        onChange={(e) => setAddHouseForm({ ...addHouseForm, unionCouncil: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                      />
                    </div>
                  </div>

                  <div>
                    <BilingualLabel en="Complete Address" ur="مکمل پتہ" required />
                    <textarea
                      value={addHouseForm.address}
                      onChange={(e) => {
                        setAddHouseForm({ ...addHouseForm, address: e.target.value });
                        if (formErrors.address) setFormErrors((prev) => ({ ...prev, address: '' }));
                      }}
                      rows={2}
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${formErrors.address ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                    />
                  </div>
                </div>
              )}

              {addHouseTab === 'LOCATION' && (
                <div className="space-y-4">
                  <div>
                    <BilingualLabel en="Project Type" ur="منصوبے کی قسم" required />
                    <select
                      value={addHouseForm.projectType}
                      onChange={(e) => {
                        setAddHouseForm({ ...addHouseForm, projectType: e.target.value });
                        if (formErrors.projectType) setFormErrors((prev) => ({ ...prev, projectType: '' }));
                      }}
                      className={`w-full px-3 py-2 border rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${formErrors.projectType ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                    >
                      <option value="">{isRTL ? 'منصوبے کی قسم منتخب کریں' : '-- Select Project Type --'}</option>
                      {PROJECT_TYPES.map((pt) => (
                        <option key={pt.value} value={pt.value}>
                          {isRTL ? pt.urdu : pt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="p-3 bg-[#F0F3FF] border border-[#95E9B0] rounded-lg text-[#00512C] font-semibold text-[11px]">
                    ACAG Program Policy: Strictly Single-Storey construction up to 800 sq.ft max covered area. House plan dimensions are recorded on the Field Engineer Mobile App.
                  </div>

                  <div className="space-y-2">
                    <BilingualLabel en="GPS Coordinates" ur="جی پی ایس نقاط" required />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleDetectGps}
                        disabled={detectingGps}
                        className="px-3 py-1.5 rounded-lg bg-[#F0F3FF] hover:bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Compass className={`h-3.5 w-3.5 ${detectingGps ? 'animate-spin' : ''}`} />
                        <span>
                          {detectingGps
                            ? (isRTL ? 'لوکیشن تلاش کی جا رہی ہے...' : 'Detecting GPS...')
                            : (isRTL ? 'میرا مقام معلوم کریں' : 'Detect My Location')}
                        </span>
                      </button>
                    </div>
                  </div>

                  {gpsNotice && (
                    <div
                      className={`p-3 rounded-lg border text-[11px] font-semibold ${
                        gpsNotice.type === 'success'
                          ? 'bg-[#A1F5BB] border-[#95E9B0] text-[#00512C]'
                          : 'bg-[#D7E3F9] border-[#D7E3F9] text-[#535F71]'
                      }`}
                    >
                      {gpsNotice.text}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <BilingualLabel en="Latitude" ur="عرض بلد" required />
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
                        className={`w-full px-3 py-2 border rounded-lg font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${formErrors.lat ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                      />
                    </div>
                    <div>
                      <BilingualLabel en="Longitude" ur="طول بلد" required />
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
                        className={`w-full px-3 py-2 border rounded-lg font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] ${formErrors.lng ? 'border-[#BA1A1A] bg-[#FFDAD6]/40' : 'bg-white border-[#BFC9BE]'}`}
                      />
                    </div>
                  </div>
                </div>
              )}

              {addHouseTab === 'ENGINEER' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-lg bg-[#F0F3FF] border border-[#95E9B0] text-[11px] text-[#111C2D] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <span className="font-bold text-[#00512C]">{isRTL ? 'مالک:' : 'Owner:'}</span> {addHouseForm.ownerName} ({addHouseForm.ownerCnic})
                    </div>
                    <div>
                      <span className="font-bold text-[#00512C]">{isRTL ? 'مقام:' : 'Location:'}</span> {addHouseForm.district}, {addHouseForm.division}
                    </div>
                    <div>
                      <span className="font-bold text-[#00512C]">{isRTL ? 'قسم:' : 'Project Type:'}</span>{' '}
                      {PROJECT_TYPES.find((p) => p.value === addHouseForm.projectType)?.label || addHouseForm.projectType}
                    </div>
                    <div className="ltr-isolate">
                      <span className="font-bold text-[#00512C]">GPS:</span> {addHouseForm.lat}, {addHouseForm.lng}
                    </div>
                  </div>

                  <div>
                    <BilingualLabel en="Assigned Field Engineer" ur="متعلقہ فیلڈ انجینئر" />
                    <select
                      value={addHouseForm.engineerId}
                      onChange={(e) => setAddHouseForm({ ...addHouseForm, engineerId: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-lg font-semibold focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    >
                      <option value="">{isRTL ? 'تفویض نہیں — بعد میں تفویض کریں' : 'Unassigned — Assign Later'}</option>
                      {engineers.map((eng) => (
                        <option key={eng.id} value={eng.id}>
                          {eng.name} — {eng.pecNo} ({eng.assignedDivision})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <BilingualLabel en="Remarks (Optional)" ur="ریمارکس / ہدایات" />
                    <textarea
                      value={addHouseForm.remarks}
                      onChange={(e) => setAddHouseForm({ ...addHouseForm, remarks: e.target.value })}
                      rows={3}
                      className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-[#E8EEFF] flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  {addHouseTab !== 'BASIC' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormErrors({});
                        setAddHouseTab(addHouseTab === 'ENGINEER' ? 'LOCATION' : 'BASIC');
                      }}
                      className="px-3.5 py-2 rounded-lg border border-[#BFC9BE] bg-white text-[#3F4941] font-bold cursor-pointer hover:bg-[#F0F3FF]"
                    >
                      {isRTL ? 'واپس' : 'Back'}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddHouseModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-[#BFC9BE] bg-white text-[#3F4941] font-bold cursor-pointer hover:bg-[#F0F3FF]"
                  >
                    {isRTL ? 'منسوخ کریں' : 'Cancel'}
                  </button>

                  {addHouseTab === 'BASIC' && (
                    <button
                      type="button"
                      onClick={handleSaveStep1AndNext}
                      className="px-5 py-2 rounded-lg bg-[#00512C] hover:bg-[#0F6B3E] text-white font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle className="h-4 w-4" />
                      <span>{isRTL ? 'محفوظ کریں اور اگلا ←' : 'Save & Next →'}</span>
                    </button>
                  )}

                  {addHouseTab === 'LOCATION' && (
                    <button
                      type="button"
                      onClick={handleSaveStep2AndNext}
                      className="px-5 py-2 rounded-lg bg-[#00512C] hover:bg-[#0F6B3E] text-white font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle className="h-4 w-4" />
                      <span>{isRTL ? 'محفوظ کریں اور اگلا ←' : 'Save & Next →'}</span>
                    </button>
                  )}

                  {addHouseTab === 'ENGINEER' && (
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-5 py-2 rounded-lg bg-[#00512C] hover:bg-[#0F6B3E] text-white font-bold shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <CheckCircle className="h-4 w-4" />
                      <span>{isSubmitting ? (isRTL ? 'محفوظ ہو رہا ہے...' : 'Saving...') : (isRTL ? 'مکان محفوظ کریں' : 'Save House')}</span>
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
        <div className="fixed inset-0 z-[100] !mt-0 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-4xl rounded-xl shadow-xl border border-[#BFC9BE] overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 bg-[#00512C] border-b border-[#0F6B3E] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="h-5 w-5 text-emerald-200 shrink-0" />
                <div>
                  <h2 className="text-sm font-bold text-white">Bulk House Upload (CSV / Excel)</h2>
                  <p className="text-[11px] text-[#95E9B0]">
                    Template columns only — any extra columns in uploaded Excel/CSV files are set to null and ignored.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3 py-1.5 rounded-md bg-white hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Download Template</span>
                </button>
                <button onClick={() => setIsUploadExcelModalOpen(false)} className="p-1.5 hover:bg-white/10 rounded-xl cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="p-3.5 rounded-lg bg-[#F0F3FF] border border-[#BFC9BE] space-y-2">
                <div className="text-[11px] font-bold text-[#3F4941] uppercase tracking-wider">
                  Download Template Columns (Allowed Import Columns)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BULK_TEMPLATE_COLUMNS.map((col) => (
                    <span
                      key={col}
                      className="px-2.5 py-1 rounded-md bg-white border border-[#BFC9BE] text-[11px] font-bold text-[#111C2D]"
                    >
                      {col}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-[#6F7A70]">
                  Any columns outside these 8 headers in an uploaded CSV/Excel file will automatically be set to <code className="font-mono font-bold text-[#111C2D]">null</code> and skipped while valid rows are imported.
                </p>
              </div>

              {importSummary ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-lg bg-[#A1F5BB] border border-[#95E9B0] text-[#00512C] font-bold text-xs">
                    Import Complete: {importSummary.successful_count || 0} created, {importSummary.duplicate_count || 0} duplicates, {importSummary.failed_count || 0} failed.
                  </div>
                  {importSummary.ignored_columns?.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-[#FFDCBD] border border-amber-300 text-[#895000] text-xs font-semibold">
                      Extra columns set to null (ignored): {importSummary.ignored_columns.join(', ')}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-[#BFC9BE] hover:border-[#00512C] rounded-xl p-8 text-center cursor-pointer bg-[#F0F3FF] hover:bg-[#F0F3FF] transition"
                  >
                    <Upload className="h-8 w-8 text-[#00512C] mx-auto mb-2" />
                    <p className="text-xs font-bold text-[#111C2D]">
                      {isParsingFile ? 'Parsing file...' : selectedFile ? selectedFile.name : 'Click to select .csv or .xlsx file'}
                    </p>
                    <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" onChange={handleFileChange} className="hidden" />
                  </div>

                  {ignoredColumns.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-[#FFDCBD] border border-amber-300 text-[#895000] text-xs font-bold">
                      Extra columns outside template (set to null & ignored): {ignoredColumns.join(', ')}
                    </div>
                  )}

                  {parsedRows.length > 0 && (
                    <div className="border border-[#BFC9BE] rounded-lg overflow-x-auto">
                      <table className="w-full text-xs min-w-[920px]">
                        <thead>
                          <tr className="bg-[#00512C] text-white font-bold uppercase text-[11px] tracking-wider">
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
                        <tbody className="divide-y divide-[#E8EEFF]">
                          {parsedRows.slice(0, 25).map((row) => (
                            <tr key={row.rowIndex} className="hover:bg-[#F0F3FF]">
                              <td className="p-2.5 whitespace-nowrap">
                                {row.isValid ? (
                                  <span className="px-2 py-0.5 rounded-full bg-[#A1F5BB] text-[#00512C] font-bold text-[10px]">Ready</span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-[#FFDAD6] text-[#BA1A1A] font-bold text-[10px]">
                                    {row.isDuplicate ? row.duplicateReason : row.errors.join(', ')}
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5 font-bold text-[#111C2D]">{row.houseIdType}</td>
                              <td className="p-2.5 font-semibold text-[#111C2D]">{row.ownerInfo}</td>
                              <td className="p-2.5 text-[#3F4941]">{row.location}</td>
                              <td className="p-2.5 text-[#3F4941]">{row.assignedEngineer}</td>
                              <td className="p-2.5 text-[#3F4941]">{row.milestoneProgress}</td>
                              <td className="p-2.5 text-[#3F4941]">{row.compliancePEQ}</td>
                              <td className="p-2.5 text-[#3F4941]">{row.status}</td>
                              <td className="p-2.5 text-[#6F7A70]">{row.actions || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="p-4 border-t border-[#BFC9BE] bg-[#F0F3FF] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsUploadExcelModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#BFC9BE] bg-white hover:bg-[#FBF9F8] text-[#3F4941] text-xs font-bold cursor-pointer"
              >
                Close
              </button>
              {!importSummary && selectedFile && (
                <button
                  type="button"
                  onClick={handleExecuteImport}
                  disabled={isImporting}
                  className="px-5 py-2 rounded-lg bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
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
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E]">
              <h3 className="text-sm font-bold text-white">Assign Field Engineer — {assignEngineerModalHouse.id}</h3>
              <button onClick={() => setAssignEngineerModalHouse(null)} className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleAssignEngineerSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#111C2D] uppercase mb-1">
                  Field Engineer <span className="text-[#BA1A1A]">*</span>
                </label>
                <select
                  value={selectedEngineerId}
                  onChange={(e) => setSelectedEngineerId(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                >
                  <option value="">Select Field Engineer</option>
                  {engineers.map((eng) => (
                    <option key={eng.id} value={eng.id}>{eng.name} ({eng.assignedDivision})</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E8EEFF]">
                <button type="button" onClick={() => setAssignEngineerModalHouse(null)} className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] font-semibold hover:bg-[#FBF9F8] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white font-semibold cursor-pointer">Confirm</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REJECT MODAL */}
      {rejectModalHouse && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E]">
              <h3 className="text-sm font-bold text-white">Reject Application — {rejectModalHouse.id}</h3>
              <button onClick={() => setRejectModalHouse(null)} className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleRejectSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#111C2D] uppercase mb-1">
                  Rejection Reason <span className="text-[#BA1A1A]">*</span>
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={3}
                  required
                  placeholder="Reason for rejection..."
                  className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-md text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E8EEFF]">
                <button type="button" onClick={() => setRejectModalHouse(null)} className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] font-semibold hover:bg-[#FBF9F8] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-md bg-[#BA1A1A] hover:bg-red-800 text-white font-semibold cursor-pointer">Reject</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHEDULE VISIT MODAL */}
      {scheduleModalHouse && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E]">
              <h3 className="text-sm font-bold text-white">Schedule Visit — {scheduleModalHouse.id}</h3>
              <button onClick={() => setScheduleModalHouse(null)} className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleScheduleSubmit} className="p-5 space-y-3 text-xs">
              <select
                value={visitScheduleForm.engineerId}
                onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, engineerId: e.target.value })}
                required
                className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
              >
                {engineers.map((eng) => <option key={eng.id} value={eng.id}>{eng.name}</option>)}
              </select>
              <select
                value={visitScheduleForm.visitType}
                onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, visitType: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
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
                  className="px-3 py-2 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                />
                <input
                  type="text"
                  value={visitScheduleForm.visitTime}
                  onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, visitTime: e.target.value })}
                  required
                  className="px-3 py-2 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                />
              </div>
              <textarea
                value={visitScheduleForm.notes}
                onChange={(e) => setVisitScheduleForm({ ...visitScheduleForm, notes: e.target.value })}
                rows={2}
                placeholder="Instructions for engineer..."
                className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-md text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E8EEFF]">
                <button type="button" onClick={() => setScheduleModalHouse(null)} className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] font-semibold hover:bg-[#FBF9F8] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white font-semibold cursor-pointer">Schedule Visit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RE-VISIT MODAL */}
      {reVisitModalHouse && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-[#BFC9BE] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E]">
              <h3 className="text-sm font-bold text-white">Schedule Re-Visit — {reVisitModalHouse.id}</h3>
              <button onClick={() => setReVisitModalHouse(null)} className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleReVisitSubmit} className="p-5 space-y-3 text-xs">
              <select
                value={reVisitForm.engineerId}
                onChange={(e) => setReVisitForm({ ...reVisitForm, engineerId: e.target.value })}
                required
                className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
              >
                {engineers.map((eng) => <option key={eng.id} value={eng.id}>{eng.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={reVisitForm.visitDate}
                  onChange={(e) => setReVisitForm({ ...reVisitForm, visitDate: e.target.value })}
                  required
                  className="px-3 py-2 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                />
                <input
                  type="text"
                  value={reVisitForm.visitTime}
                  onChange={(e) => setReVisitForm({ ...reVisitForm, visitTime: e.target.value })}
                  required
                  className="px-3 py-2 bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
                />
              </div>
              <textarea
                value={reVisitForm.reason}
                onChange={(e) => setReVisitForm({ ...reVisitForm, reason: e.target.value })}
                rows={2}
                required
                className="w-full px-3 py-2 bg-white border border-[#BFC9BE] rounded-md text-[#111C2D] focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C]"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E8EEFF]">
                <button type="button" onClick={() => setReVisitModalHouse(null)} className="px-4 py-1.5 rounded-md border border-[#BFC9BE] text-[#3F4941] font-semibold hover:bg-[#FBF9F8] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white font-semibold cursor-pointer">Confirm Re-Visit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULLSCREEN PHOTO LIGHTBOX MODAL */}
      {lightboxIndex !== null && filteredHousePhotos[lightboxIndex] && (() => {
        const currentPhoto = filteredHousePhotos[lightboxIndex];
        const total = filteredHousePhotos.length;
        const canPrev = lightboxIndex > 0;
        const canNext = lightboxIndex < total - 1;
        return (
          <div
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-[130] !mt-0 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden border border-[#BFC9BE] shadow-2xl flex flex-col max-h-[92vh]"
            >
              <div className="flex items-center justify-between px-4 py-3 bg-[#00512C] text-white">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Camera className="h-4 w-4 text-[#95E9B0]" />
                  <span>{selectedHouse?.id}</span>
                  <span className="px-2 py-0.5 rounded bg-white/15 text-[10.5px]">
                    Stage {currentPhoto.milestone_no || '-'}
                  </span>
                  <span className="text-[#95E9B0] font-semibold">
                    ({lightboxIndex + 1} / {total})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={currentPhoto.image_ref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Open Original</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(null)}
                    className="p-1 rounded text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="relative bg-slate-900 flex items-center justify-center h-[60vh]">
                <img
                  src={currentPhoto.image_ref}
                  alt={`House Photo ${lightboxIndex + 1}`}
                  className="max-h-full max-w-full object-contain"
                />
                {canPrev && (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(lightboxIndex - 1)}
                    className="absolute left-3 p-2 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg cursor-pointer"
                    title="Previous Photo"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}
                {canNext && (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(lightboxIndex + 1)}
                    className="absolute right-3 p-2 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg cursor-pointer"
                    title="Next Photo"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                )}
              </div>

              <div className="px-4 py-3 bg-[#F0F3FF] border-t border-[#BFC9BE] flex flex-wrap items-center justify-between gap-2 text-xs text-[#111C2D]">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    <strong className="text-[#00512C]">Uploaded By:</strong>{' '}
                    {currentPhoto.uploaded_by_name || selectedHouse?.engineerName || 'Field Upload'}
                  </span>
                  {currentPhoto.captured_at && (
                    <span>
                      <strong className="text-[#00512C]">Captured:</strong>{' '}
                      {formatPhotoDate(currentPhoto.captured_at)}
                    </span>
                  )}
                </div>
                {(currentPhoto.latitude || currentPhoto.longitude) && (
                  <span className="font-mono text-[11px] text-[#3F4941]">
                    GPS: {currentPhoto.latitude}, {currentPhoto.longitude}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
