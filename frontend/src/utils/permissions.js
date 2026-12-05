export const PORTAL_PAGES = [
  { key: 'dashboard', label: 'Dashboard', labelUr: 'ڈیش بورڈ', path: '/' },
  { key: 'houses', label: 'Houses', labelUr: 'مکانات کا انتظام', path: '/houses' },
  { key: 'engineer-visits', label: 'Engineer Visits', labelUr: 'معائناتی دورے', path: '/engineer-visits' },
  { key: 'review-queue', label: 'HITL Review Queue', labelUr: 'معائنہ جائزہ قطار', path: '/review-queue' },
  { key: 'handover', label: 'House Handover', labelUr: 'مکان کی حوالگی', path: '/handover' },
  { key: 'engineers', label: 'Engineers', labelUr: 'فیلڈ انجینئرز', path: '/engineers' },
  { key: 'safety', label: 'Safety Management', labelUr: 'سیفٹی و تحفظ کنٹرول', path: '/safety' },
  { key: 'environmental', label: 'Environmental Monitoring', labelUr: 'ماحولیاتی مانیٹرنگ', path: '/environmental' },
  { key: 'ai-hazards', label: 'AI Hazard Detection', labelUr: 'اے آئی خطرات کا سراغ', path: '/ai-hazards' },
  { key: 'gis-map', label: 'GIS Map', labelUr: 'جی آئی ایس نقشہ', path: '/gis-map' },
  { key: 'reports', label: 'Reports & Analytics', labelUr: 'رپورٹس و اینالیٹکس', path: '/reports' },
  { key: 'users', label: 'Users', labelUr: 'صارفین و رسائی', path: '/users' },
  { key: 'notifications', label: 'Notifications', labelUr: 'اطلاعات و الرٹس', path: '/notifications' },
  { key: 'settings', label: 'Settings', labelUr: 'سسٹم ترتیبات', path: '/settings' },
];

export const ALL_PAGE_KEYS = PORTAL_PAGES.map((p) => p.key);

export const PAGE_PATH_MAP = PORTAL_PAGES.reduce((acc, item) => {
  acc[item.key] = item.path;
  return acc;
}, {});

export function getAllowedPagesFromUser(user) {
  if (!user) return [];
  return ALL_PAGE_KEYS;
}

export function hasPageAccessForUser(user) {
  return Boolean(user);
}

export function getFirstAllowedPath() {
  return '/';
}
