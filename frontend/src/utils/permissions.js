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

export const DEFAULT_SUB_ADMIN_PAGES = [
  'dashboard',
  'houses',
  'engineer-visits',
  'engineers',
];

export const PAGE_PATH_MAP = PORTAL_PAGES.reduce((acc, item) => {
  acc[item.key] = item.path;
  return acc;
}, {});

export function getAllowedPagesFromUser(user) {
  if (!user) return [];
  const role = user.role;
  if (role === 'ADMIN' || user.is_superuser) {
    return ALL_PAGE_KEYS;
  }
  if (role === 'SUB_ADMIN') {
    const pages = Array.isArray(user.allowed_pages) ? user.allowed_pages : DEFAULT_SUB_ADMIN_PAGES;
    const validSet = new Set(ALL_PAGE_KEYS);
    return pages.filter((p) => validSet.has(p));
  }
  return [];
}

export function hasPageAccessForUser(user, pageKey) {
  if (!user) return false;
  if (user.role === 'ADMIN' || user.is_superuser) return true;
  if (user.role === 'SUB_ADMIN') {
    return getAllowedPagesFromUser(user).includes(pageKey);
  }
  return false;
}

export function getFirstAllowedPath(allowedPages) {
  if (!Array.isArray(allowedPages) || allowedPages.length === 0) {
    return null;
  }
  const firstPage = PORTAL_PAGES.find((p) => allowedPages.includes(p.key));
  return firstPage ? firstPage.path : null;
}
