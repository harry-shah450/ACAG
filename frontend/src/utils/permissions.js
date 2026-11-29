export const PORTAL_PAGES = [
  {
    key: 'dashboard',
    path: '/',
    label: 'Dashboard Overview',
    labelUrdu: 'ڈیش بورڈ جائزہ',
    description: 'Executive KPIs, charts, alerts, and system overview',
  },
  {
    key: 'houses',
    path: '/houses',
    label: 'Houses Management',
    labelUrdu: 'مکانات کا انتظام',
    description: 'Manage housing projects, milestones, and approvals',
  },
  {
    key: 'engineer-visits',
    path: '/engineer-visits',
    label: 'Engineer Visits',
    labelUrdu: 'انجینئر معائنہ دورے',
    description: 'Field inspection schedules, visit logs, and reports',
  },
  {
    key: 'engineers',
    path: '/engineers',
    label: 'Engineers Directory',
    labelUrdu: 'انجینئرز ڈائریکٹری',
    description: 'Junior & field engineers directory and performance scorecards',
  },
  {
    key: 'labour',
    path: '/labour',
    label: 'Labour Management',
    labelUrdu: 'لیبر مینجمنٹ',
    description: 'Worker enrollment and safety training records',
  },
  {
    key: 'safety',
    path: '/safety',
    label: 'Safety & HSE',
    labelUrdu: 'سیفٹی اور ایچ ایس ای',
    description: 'HSE compliance checklists and site safety incidents',
  },
  {
    key: 'environmental',
    path: '/environmental',
    label: 'Environmental Monitoring',
    labelUrdu: 'ماحولیاتی نگرانی',
    description: 'Weather advisories, heatwave, and site risk monitoring',
  },
  {
    key: 'ai-hazards',
    path: '/ai-hazards',
    label: 'AI Hazard Detection',
    labelUrdu: 'اے آئی خطرات کی نشاندہی',
    description: 'AI computer vision inspection and hazard review queue',
  },
  {
    key: 'loans',
    path: '/loans',
    label: 'Loan Management',
    labelUrdu: 'قرضہ جات کا انتظام',
    description: 'Bank of Punjab loan tranches and disbursements',
  },
  {
    key: 'gis-map',
    path: '/gis-map',
    label: 'GIS Map',
    labelUrdu: 'جی آئی ایس نقشہ',
    description: 'Geospatial map of all housing construction sites',
  },
  {
    key: 'reports',
    path: '/reports',
    label: 'Reports & Analytics',
    labelUrdu: 'رپورٹس اور تجزیات',
    description: 'Daily Progress Reports (DPR) and district Excel exports',
  },
  {
    key: 'users',
    path: '/users',
    label: 'Users & Access Control',
    labelUrdu: 'صارفین اور رسائی کنٹرول',
    description: 'Create and manage Admin and Sub-Admin accounts',
  },
  {
    key: 'notifications',
    path: '/notifications',
    label: 'Notifications Center',
    labelUrdu: 'اطلاعات کا مرکز',
    description: 'System alerts, hazard warnings, and notifications',
  },
  {
    key: 'settings',
    path: '/settings',
    label: 'System Settings',
    labelUrdu: 'سسٹم سیٹنگز',
    description: 'System rules, profile settings, and audit logs',
  },
];

export const ALL_PAGE_KEYS = PORTAL_PAGES.map((p) => p.key);

export const DEFAULT_SUB_ADMIN_PAGES = [
  'dashboard',
  'houses',
  'engineer-visits',
  'engineers',
];

export const getFirstAllowedPath = (allowedPages = []) => {
  const allowedSet = new Set(allowedPages);
  const first = PORTAL_PAGES.find((p) => allowedSet.has(p.key));
  return first ? first.path : null;
};
