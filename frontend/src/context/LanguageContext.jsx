import React, { createContext, useContext, useState, useEffect } from 'react';

const LanguageContext = createContext(null);

export const translations = {
  en: {
    brandTitle: 'ACAG ADMIN',
    brandSubtitle: 'APNI CHHAT APNA GHAR',
    subHeader: 'Government of Punjab Housing Program & Quality Monitoring Portal',
    dashboardOverview: 'Executive Dashboard Overview',
    dashboardDesc: 'Real-time monitoring and control for ACAG housing, engineers, inspections & safety across Punjab',
    searchPlaceholder: 'Search house ID, owner, CNIC, district, engineer...',
    reportBtn: 'Export DPR',
    newProjectBtn: 'Schedule Visit',
    viewAll: 'View All',
    fullMap: 'Full GIS Map',
    layers: 'Layers',
    switchRole: 'Role:',
    logout: 'Sign Out',
    copyright: 'Government of Punjab — Housing, Urban Development & Public Health Engineering Department. All Rights Reserved',
    systemTitle: 'Government of Punjab - ACAG Construction Monitoring System',

    // Sidebar Navigation
    navDashboard: 'Dashboard',
    navHouses: 'Houses',
    navEngineerVisits: 'Engineer Visits',
    navReviewQueue: 'HITL Review Queue',
    navHandover: 'House Handover',
    navEngineers: 'Engineers',
    navSafetyManagement: 'Safety Management',
    navEnvironmentalMonitoring: 'Environmental Monitoring',
    navAiHazards: 'AI Hazard Detection',
    navGisMap: 'GIS Map',
    navReportsAnalytics: 'Reports & Analytics',
    navUsers: 'Users',
    navNotifications: 'Notifications',
    navSettings: 'Settings',

    // Top Stats & KPIs
    totalHouses: 'Total Houses',
    pendingApplications: 'Pending Applications',
    underConstruction: 'Under Construction',
    completedHouses: 'Completed Houses',
    pendingInspections: 'Pending Inspections',
    totalEngineers: 'Total Engineers',
    openSafetyIssues: 'Open Safety Issues',

    // Phases
    stageFoundation: 'Foundation',
    stagePlinth: 'Plinth',
    stageRoof: 'Roof',
    stageFinishing: 'Finishing',
    stageCompleted: 'Completed',

    // Statuses
    statusPending: 'Pending',
    statusApproved: 'Approved',
    statusUnderConstruction: 'Under Construction',
    statusCompleted: 'Completed',
    statusReVisit: 'Re-Visit Required',
    statusRejected: 'Rejected',
    statusScheduled: 'Scheduled',
    statusActive: 'Active',
    statusInactive: 'Inactive',
    statusOpen: 'Open',
    statusInProgress: 'In Progress',
    statusResolved: 'Resolved',

    // Handover
    handoverTitle: 'Digital Handover & Utility Clearance',
    handoverDesc: 'Verify 4-point utility connections, capture dual signatures & generate completion certificates',
    totalHandedOver: 'Total Handed Over',
    pendingHandover: 'Pending Handover',
    underConstructionCount: 'Under Construction',
    caseId: 'House ID',
    applicantName: 'Owner Name',
    utilitiesChecklist: 'Utilities Checklist',
    dualSignatures: 'Dual Signatures',
    manageHandover: 'Manage Handover',
    electricity: 'Electricity',
    gas: 'Gas',
    water: 'Water',
    drainage: 'Drainage',
    save: 'Save Checklist',
    signBeneficiary: 'Beneficiary Sign',
    signEngineer: 'Engineer Sign',

    // Safety & AI Hazards
    safetyIncidents: 'Safety Incidents',
    environmentalAdvisories: 'Environmental Advisories',
    criticalDetections: 'Critical Detections',
    photosAudited: 'Photos Audited',
    yoloEngineActive: 'AI Quality Engine',
    aiConfidence: 'AI Confidence',
    detectedAnomaly: 'Detected Anomaly',

    // General Action Labels
    actions: 'Actions',
    status: 'Status',
    stage: 'Stage',
    owner: 'Owner',
    location: 'Location',
    engineer: 'Field Engineer',
    progress: 'Progress',
    safety: 'Safety',
    date: 'Date',
    details: 'Details',
    approve: 'Approve',
    reject: 'Reject',
    schedule: 'Schedule',
    saveChanges: 'Save Changes',
    cancel: 'Cancel',
    superAdmin: 'Super Administrator',
    subAdmin: 'Sub-Admin',
    filter: 'Filter',
    search: 'Search',
    all: 'All',
    close: 'Close',
    viewDetails: 'View Details',
    exportPdf: 'Export PDF',
    download: 'Download',
    submit: 'Submit',
    username: 'Username',
    gmailAddress: 'Gmail Address',
    gmailError: 'Please enter a valid Gmail address (e.g. name@gmail.com).',
    password: 'Password',
    signIn: 'Log In',
    forgotPassword: 'Forgot Password?',
    forgotPasswordTitle: 'Reset Your Password',
    forgotPasswordDesc: 'Enter your registered Gmail address to receive an OTP.',
    emailOrUsername: 'Gmail Address',
    sendOtp: 'Send OTP',
    otpCode: 'OTP Code',
    otpPrompt: 'Enter the 6-digit OTP sent to your Gmail',
    verifyOtp: 'Verify OTP',
    resendOtp: 'Resend OTP',
    newPassword: 'New Password',
    confirmPassword: 'Confirm Password',
    savePassword: 'Save Password',
    backToLogin: 'Back to Log In',
    passwordMismatch: 'New password and confirm password do not match.',
    passwordMinLength: 'Password must be at least 8 characters long.',
    passwordSavedMsg: 'Password saved successfully. You can now log in.',
    loginError: 'Please enter a valid Gmail address and password',
  },

  ur: {
    brandTitle: 'اے سی اے جی ایڈمن',
    brandSubtitle: 'اپنی چھت اپنا گھر',
    subHeader: 'حکومت پنجاب ہاؤسنگ پروگرام و کوالٹی مانیٹرنگ پورٹل',
    dashboardOverview: 'ڈیش بورڈ جائزہ',
    dashboardDesc: 'پنجاب بھر میں اے سی اے جی مکانات، انجینئرز، معائنہ اور سیفٹی کا مکمل مانیٹرنگ سسٹم',
    searchPlaceholder: 'مکان نمبر، شناختی کارڈ، ضلع یا انجینئر تلاش کریں...',
    reportBtn: 'ڈی پی آر رپورٹ',
    newProjectBtn: 'معائنہ شیڈول کریں',
    viewAll: 'تمام دیکھیں',
    fullMap: 'مکمل جی آئی ایس نقشہ',
    layers: 'تہیں',
    switchRole: 'کردار:',
    logout: 'لاگ آؤٹ',
    copyright: 'حکومت پنجاب — محکمہ ہاؤسنگ، اربن ڈویلپمنٹ و پبلک ہیلتھ انجینئرنگ۔ جملہ حقوق محفوظ ہیں',
    systemTitle: 'حکومت پنجاب - اپنی چھت اپنا گھر تعمیراتی مانیٹرنگ سسٹم',

    // Sidebar Navigation
    navDashboard: 'ڈیش بورڈ',
    navHouses: 'مکانات کا انتظام',
    navEngineerVisits: 'معائناتی دورے',
    navReviewQueue: 'معائنہ جائزہ قطار',
    navHandover: 'مکان کی حوالگی',
    navEngineers: 'فیلڈ انجینئرز',
    navSafetyManagement: 'سیفٹی و تحفظ کنٹرول',
    navEnvironmentalMonitoring: 'ماحولیاتی مانیٹرنگ',
    navAiHazards: 'اے آئی خطرات کا سراغ',
    navGisMap: 'جی آئی ایس نقشہ',
    navReportsAnalytics: 'رپورٹس و اینالیٹکس',
    navUsers: 'صارفین و رسائی',
    navNotifications: 'اطلاعات و الرٹس',
    navSettings: 'سسٹم ترتیبات',

    // Top Stats & KPIs
    totalHouses: 'کل مکانات',
    pendingApplications: 'زیر التواء درخواستیں',
    underConstruction: 'زیر تعمیر مکانات',
    completedHouses: 'مکمل شدہ مکانات',
    pendingInspections: 'زیر التواء معائنہ جات',
    totalEngineers: 'کل انجینئرز',
    openSafetyIssues: 'سیفٹی مسائل',

    // Phases
    stageFoundation: 'بنیاد',
    stagePlinth: 'پلنتھ',
    stageRoof: 'چھت',
    stageFinishing: 'فنشنگ',
    stageCompleted: 'مکمل شدہ',

    // Statuses
    statusPending: 'زیر التواء',
    statusApproved: 'منظور شدہ',
    statusUnderConstruction: 'زیر تعمیر',
    statusCompleted: 'مکمل شدہ',
    statusReVisit: 'دوبارہ معائنہ مطلوب',
    statusRejected: 'مسترد شدہ',
    statusScheduled: 'شیڈول شدہ',
    statusActive: 'فعال',
    statusInactive: 'غیر فعال',
    statusOpen: 'کھلا ہے',
    statusInProgress: 'زیر کارروائی',
    statusResolved: 'حل شدہ',

    // Handover
    handoverTitle: 'ڈیجیٹل حوالگی اور سہولیات کی تصدیق',
    handoverDesc: 'بجلی، گیس، پانی و نکاسی کی تصدیق، دوہرے دستخط اور تکمیل سرٹیفکیٹ',
    totalHandedOver: 'مکمل حوالگی',
    pendingHandover: 'زیر التواء حوالگی',
    underConstructionCount: 'زیر تعمیر مکانات',
    caseId: 'مکان آئی ڈی',
    applicantName: 'مالک کا نام',
    utilitiesChecklist: 'بنیادی سہولیات',
    dualSignatures: 'دوہرے دستخط',
    manageHandover: 'حوالگی کا انتظام',
    electricity: 'بجلی',
    gas: 'گیس',
    water: 'پانی',
    drainage: 'نکاسی آب',
    save: 'محفوظ کریں',
    signBeneficiary: 'مالک کے دستخط',
    signEngineer: 'انجینئر کے دستخط',

    // Safety & AI Hazards
    safetyIncidents: 'سیفٹی واقعات و خلاف ورزیاں',
    environmentalAdvisories: 'ماحولیاتی و موسمی انتباہات',
    criticalDetections: 'شدید خطرات کی نشاندہی',
    photosAudited: 'تصاویر کا اے آئی آڈٹ',
    yoloEngineActive: 'اے آئی کوالٹی انجن',
    aiConfidence: 'اے آئی اعتماد کی شرح',
    detectedAnomaly: 'نشاندہی شدہ خامی / خطرہ',

    // General Action Labels
    actions: 'اقدامات',
    status: 'حیثیت',
    stage: 'مرحلہ',
    owner: 'مالک مکان',
    location: 'مقام و ضلع',
    engineer: 'نگران فیلڈ انجینئر',
    progress: 'پیش رفت',
    safety: 'حفاظتی کیفیت',
    date: 'تاریخ',
    details: 'تفصیلات',
    approve: 'منظور کریں',
    reject: 'مسترد کریں',
    schedule: 'شیڈول کریں',
    saveChanges: 'تبدیلیاں محفوظ کریں',
    cancel: 'منسوخ کریں',
    superAdmin: 'سپر ایڈمنسٹریٹر',
    subAdmin: 'سب ایڈمن',
    filter: 'فلٹر',
    search: 'تلاش کریں',
    all: 'تمام',
    close: 'بند کریں',
    viewDetails: 'تفصیلات دیکھیں',
    exportPdf: 'پی ڈی ایف برآمد کریں',
    download: 'ڈاؤن لوڈ',
    submit: 'ارسال کریں',
    username: 'صارف کا نام',
    gmailAddress: 'جی میل ایڈریس',
    gmailError: 'براہ کرم درست جی میل ایڈریس درج کریں (مثلاً name@gmail.com)۔',
    password: 'پاس ورڈ',
    signIn: 'لاگ ان',
    forgotPassword: 'پاس ورڈ بھول گئے؟',
    forgotPasswordTitle: 'پاس ورڈ دوبارہ ترتیب دیں',
    forgotPasswordDesc: 'او ٹی پی حاصل کرنے کے لیے اپنا رجسٹرڈ جی میل ایڈریس درج کریں۔',
    emailOrUsername: 'جی میل ایڈریس',
    sendOtp: 'او ٹی پی بھیجیں',
    otpCode: 'او ٹی پی کوڈ',
    otpPrompt: 'اپنے جی میل پر موصول ہونے والا 6 ہندسوں کا او ٹی پی درج کریں',
    verifyOtp: 'او ٹی پی کی تصدیق کریں',
    resendOtp: 'او ٹی پی دوبارہ بھیجیں',
    newPassword: 'نیا پاس ورڈ',
    confirmPassword: 'پاس ورڈ کی تصدیق کریں',
    savePassword: 'پاس ورڈ محفوظ کریں',
    backToLogin: 'لاگ ان پر واپس جائیں',
    passwordMismatch: 'نیا پاس ورڈ اور تصدیقی پاس ورڈ آپس میں نہیں ملتے۔',
    passwordMinLength: 'پاس ورڈ کم از کم 8 حروف کا ہونا چاہیے۔',
    passwordSavedMsg: 'پاس ورڈ کامیابی سے محفوظ ہو گیا ہے۔ اب آپ لاگ ان کر سکتے ہیں۔',
    loginError: 'براہ کرم درست جی میل ایڈریس اور پاس ورڈ درج کریں',
  }
};

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('app_language') || 'en';
  });

  useEffect(() => {
    localStorage.setItem('app_language', language);
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  const t = (key) => {
    return translations[language]?.[key] || translations['en']?.[key] || key;
  };

  const isRTL = language === 'ur';

  const toggleLanguage = () => {
    setLanguage((prev) => (prev === 'en' ? 'ur' : 'en'));
  };

  const changeLanguage = (lang) => {
    setLanguage(lang);
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, changeLanguage, t, isRTL }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
