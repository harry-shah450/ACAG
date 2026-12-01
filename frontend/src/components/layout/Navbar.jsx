import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, TEST_USERS } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { LanguageToggle } from '../common/LanguageToggle';
import {
  Search,
  Bell,
  Settings,
  LogOut,
  ChevronDown,
  RefreshCw,
  CheckCircle2,
  Check,
  ArrowRight,
  ShieldAlert,
  CloudSun,
  Home,
  Menu
} from 'lucide-react';

export const Navbar = ({ mobileMenuOpen, setMobileMenuOpen }) => {
  const { user, logout, quickLogin, role, hasPageAccess } = useAuth();
  const { t, isRTL } = useLanguage();
  const {
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    houses,
    engineers,
    visits,
    safetyIssues,
  } = useDashboardData();
  const navigate = useNavigate();

  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState({
    houses: [],
    engineers: [],
    visits: [],
    safety: [],
    totalCount: 0,
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const notifRef = useRef(null);
  const roleRef = useRef(null);
  const searchRef = useRef(null);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      console.error('Logout error', e);
    } finally {
      navigate('/login');
    }
  };

  const unreadCount = notifications?.filter((n) => n.unread)?.length || 0;

  useEffect(() => {
    if (searchQuery.trim().length > 1) {
      const q = searchQuery.toLowerCase();

      const matchedHouses = hasPageAccess('houses') ? (houses || []).filter(
        (h) =>
          (h.id || '').toLowerCase().includes(q) ||
          (h.ownerName || '').toLowerCase().includes(q) ||
          (h.ownerCnic || '').toLowerCase().includes(q) ||
          (h.district || '').toLowerCase().includes(q) ||
          (h.division || '').toLowerCase().includes(q)
      ).slice(0, 3) : [];

      const matchedEngineers = hasPageAccess('engineers') ? (engineers || []).filter(
        (e) =>
          (e.name || '').toLowerCase().includes(q) ||
          (e.pecNo || '').toLowerCase().includes(q) ||
          (e.assignedDivision || '').toLowerCase().includes(q) ||
          (e.assignedDistrict || '').toLowerCase().includes(q) ||
          (e.contact || '').toLowerCase().includes(q) ||
          (e.phone || '').toLowerCase().includes(q) ||
          (e.email || '').toLowerCase().includes(q) ||
          (e.degree16 || '').toLowerCase().includes(q) ||
          (e.degree18 || '').toLowerCase().includes(q) ||
          (e.cnic || '').toLowerCase().includes(q)
      ).slice(0, 5) : [];

      const matchedVisits = hasPageAccess('engineer-visits') ? (visits || []).filter(
        (v) =>
          String(v.id || '').toLowerCase().includes(q) ||
          (v.visitCode || '').toLowerCase().includes(q) ||
          (v.engineerName || '').toLowerCase().includes(q) ||
          (v.houseId || '').toLowerCase().includes(q) ||
          (v.stage || '').toLowerCase().includes(q)
      ).slice(0, 3) : [];

      const matchedSafety = hasPageAccess('safety') ? (safetyIssues || []).filter(
        (s) =>
          String(s.id || '').toLowerCase().includes(q) ||
          (s.houseId || '').toLowerCase().includes(q) ||
          (s.issueType || '').toLowerCase().includes(q) ||
          (s.severity || '').toLowerCase().includes(q)
      ).slice(0, 2) : [];

      const total = matchedHouses.length + matchedEngineers.length + matchedVisits.length + matchedSafety.length;

      setSearchResults({
        houses: matchedHouses,
        engineers: matchedEngineers,
        visits: matchedVisits,
        safety: matchedSafety,
        totalCount: total,
      });
      setSearchOpen(true);
    } else {
      setSearchResults({
        houses: [],
        engineers: [],
        visits: [],
        safety: [],
        totalCount: 0,
      });
      setSearchOpen(false);
    }
  }, [searchQuery, houses, engineers, visits, safetyIssues, hasPageAccess]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifDropdownOpen(false);
      }
      if (roleRef.current && !roleRef.current.contains(event.target)) {
        setRoleDropdownOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleQuickSwitch = async (roleName) => {
    setSwitching(true);
    setRoleDropdownOpen(false);
    try {
      await quickLogin(roleName);
      window.location.reload();
    } catch (e) {
      console.error(e);
    } finally {
      setSwitching(false);
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'QUALITY_ISSUE':
        return <ShieldAlert className="h-4 w-4 text-rose-600" />;
      case 'RECTIFICATION_ISSUED':
        return <CloudSun className="h-4 w-4 text-amber-600" />;
      case 'HANDOVER_READY':
        return <Home className="h-4 w-4 text-emerald-600" />;
      default:
        return <CheckCircle2 className="h-4 w-4 text-teal-600" />;
    }
  };

  return (
    <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white px-2.5 sm:px-4 md:px-7 shadow-xs">
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen?.(!mobileMenuOpen)}
          className="md:hidden p-1.5 sm:p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer shrink-0"
          title="Toggle Navigation Menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full bg-emerald-500 ring-2 sm:ring-4 ring-emerald-100 animate-pulse shrink-0" />
          <div className="overflow-hidden min-w-0">
            <span className="text-xs md:text-sm font-black text-slate-900 tracking-tight leading-none block truncate max-w-[130px] sm:max-w-none">
              {t('brandSubtitle')}
            </span>
            <span className="text-[10px] text-slate-500 font-bold hidden sm:inline-block truncate">
              {isRTL ? 'حکومت پنجاب • ہاؤسنگ مینجمنٹ پورٹل' : 'Government of Punjab • Housing Management Portal'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2.5 md:gap-4 shrink-0">
        <div className="relative hidden md:block w-72 lg:w-96" ref={searchRef}>
          <Search className={`h-4 w-4 text-slate-400 absolute ${isRTL ? 'right-3' : 'left-3'} top-2.5`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) {
                setSearchOpen(false);
                if (hasPageAccess('houses')) {
                  navigate(`/houses`);
                }
              }
            }}
            placeholder={isRTL ? 'مکانات، انجینئرز، دورے تلاش کریں...' : 'Search houses, engineers, visits, safety...'}
            className={`w-full ${isRTL ? 'pr-9 pl-3 text-right' : 'pl-9 pr-8'} py-1.5 text-xs bg-slate-50 border border-slate-200/90 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 text-slate-800 transition`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute ${isRTL ? 'left-3' : 'right-3'} top-2 text-slate-400 hover:text-slate-600 text-xs font-bold`}
            >
              ✕
            </button>
          )}

          {searchOpen && (
            <div className={`absolute ${isRTL ? 'right-0' : 'left-0'} mt-2 w-full max-h-[75vh] overflow-y-auto rounded-2xl bg-white p-2.5 shadow-2xl border border-slate-200 z-50 animate-in fade-in space-y-2`}>
              {searchResults.totalCount === 0 ? (
                <div className="p-4 text-center text-slate-400 text-xs font-bold">
                  {isRTL ? `"${searchQuery}" کے لیے کوئی ریکارڈ نہیں ملا` : `No records found matching "${searchQuery}"`}
                </div>
              ) : (
                <>
                  {searchResults.houses.length > 0 && (
                    <div>
                      <div className="px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-slate-400">
                        {isRTL ? `مکانات (${searchResults.houses.length})` : `Houses (${searchResults.houses.length})`}
                      </div>
                      {searchResults.houses.map((h) => (
                        <button
                          key={h.id}
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate(`/houses?highlight=${h.id}`);
                          }}
                          className="w-full text-left p-2 rounded-xl hover:bg-orange-50/80 transition flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <div className="text-xs font-black text-slate-900 group-hover:text-orange-900">{h.id} — {h.ownerName}</div>
                            <div className="text-[10px] text-slate-500">{h.district}, {h.division} • {h.stage}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {h.progressPct}%
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.engineers.length > 0 && (
                    <div className="pt-1 border-t border-slate-100">
                      <div className="px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-slate-400">
                        {isRTL ? `فیلڈ انجینئرز (${searchResults.engineers.length})` : `Field Engineers (${searchResults.engineers.length})`}
                      </div>
                      {searchResults.engineers.map((e) => (
                        <button
                          key={e.id}
                          onClick={() => {
                            setSearchOpen(false);
                            const qVal = (e.name || '').replace(/^Engr\.\s*/i, '').trim() || e.name;
                            setSearchQuery('');
                            navigate(`/engineers?search=${encodeURIComponent(qVal)}`);
                          }}
                          className="w-full text-left p-2 rounded-xl hover:bg-orange-50/80 transition flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <div className="text-xs font-black text-slate-900 group-hover:text-orange-900">{e.name}</div>
                            <div className="text-[10px] text-slate-500">{e.pecNo} • {e.assignedDivision}{e.assignedDistrict ? ` (${e.assignedDistrict})` : ''}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-purple-50 text-purple-800 border border-purple-200">
                            {e.completedVisits || 0} {isRTL ? 'دورے' : 'Visits'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.visits.length > 0 && (
                    <div className="pt-1 border-t border-slate-100">
                      <div className="px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-slate-400">
                        {isRTL ? `انجینئر دورے (${searchResults.visits.length})` : `Engineer Visits (${searchResults.visits.length})`}
                      </div>
                      {searchResults.visits.map((v) => (
                        <button
                          key={v.id}
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate('/engineer-visits');
                          }}
                          className="w-full text-left p-2 rounded-xl hover:bg-orange-50/80 transition flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <div className="text-xs font-black text-slate-900 group-hover:text-orange-900">{v.visitCode} — {v.engineerName}</div>
                            <div className="text-[10px] text-slate-500">{v.houseId} • {v.stage}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-50 text-amber-800 border border-amber-200">
                            {v.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.safety.length > 0 && (
                    <div className="pt-1 border-t border-slate-100">
                      <div className="px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-slate-400">
                        {isRTL ? `سیفٹی مسائل (${searchResults.safety.length})` : `Safety Incidents (${searchResults.safety.length})`}
                      </div>
                      {searchResults.safety.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate('/safety');
                          }}
                          className="w-full text-left p-2 rounded-xl hover:bg-orange-50/80 transition flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <div className="text-xs font-black text-slate-900 group-hover:text-orange-900">{s.id} — {s.issueType}</div>
                            <div className="text-[10px] text-slate-500">{s.houseId} • {s.assignedEngineer}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-50 text-rose-700 border border-rose-200">
                            {s.severity}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
            className={`relative p-1.5 sm:p-2 rounded-xl transition cursor-pointer ${
              notifDropdownOpen ? 'bg-orange-50 text-orange-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
            }`}
            title="System Alerts & Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-rose-600 ring-2 ring-white animate-pulse" />
            )}
          </button>

          {notifDropdownOpen && (
            <div className={`absolute ${isRTL ? 'left-0 sm:left-auto sm:right-0' : 'right-0'} mt-2 w-[calc(100vw-32px)] max-w-sm sm:w-80 sm:max-w-none rounded-2xl bg-white p-3 shadow-2xl border border-slate-200 z-50 animate-in fade-in slide-in-from-top-2`}>
              <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-slate-900">{t('navNotifications')}</span>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                      {unreadCount} {isRTL ? 'نئی' : 'unread'}
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-[11px] font-bold text-orange-700 hover:text-orange-900 cursor-pointer flex items-center gap-1"
                  >
                    <Check className="h-3 w-3" />
                    <span>{isRTL ? 'سب پڑھا ہوا نشان زد کریں' : 'Mark all read'}</span>
                  </button>
                )}
              </div>

              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {notifications.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400 font-semibold">
                    {isRTL ? 'ابھی تک کوئی اطلاع نہیں ہے۔' : 'No notifications recorded yet.'}
                  </div>
                ) : (
                  notifications.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      onClick={() => markNotificationRead(item.id)}
                      className={`p-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                        item.unread
                          ? 'bg-orange-50/50 border-orange-200/80 shadow-2xs'
                          : 'bg-white border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0 p-1.5 rounded-lg bg-slate-100">
                        {getNotificationIcon(item.type)}
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <div className="text-xs font-black text-slate-900 truncate">
                          {item.title}
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">
                          {item.description}
                        </p>
                        <div className="text-[9.5px] text-slate-400 font-bold mt-1">
                          {item.time} {item.house_id && `• ${item.house_id}`}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {hasPageAccess('notifications') && (
                <div className="pt-2 mt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifDropdownOpen(false);
                      navigate('/notifications');
                    }}
                    className="w-full py-2 text-center text-xs font-extrabold text-orange-700 hover:text-orange-900 bg-orange-50/70 hover:bg-orange-100/70 rounded-xl transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>{isRTL ? `تمام اطلاعات دیکھیں (${notifications.length})` : `View All Notifications (${notifications.length})`}</span>
                    <ArrowRight className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <LanguageToggle />

        <div className="relative hidden sm:block" ref={roleRef}>
          <button
            onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/90 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title="Switch account"
          >
            <RefreshCw className={`h-3 w-3 text-slate-500 ${switching ? 'animate-spin' : ''}`} />
            <span className="text-[11px] text-slate-500">{t('switchRole')}</span>
            <span className="font-extrabold text-orange-950">
              {isRTL
                ? user?.role === 'ADMIN' ? 'سپر ایڈمن' : user?.role === 'SUB_ADMIN' ? 'سب ایڈمن' : user?.role === 'FIELD_ENGINEER' ? 'فیلڈ انجینئر' : 'ریویو انجینئر'
                : (user?.role?.split('_')[0] || 'Admin')}
            </span>
            <ChevronDown className="h-3 w-3 text-slate-400" />
          </button>

          {roleDropdownOpen && (
            <div className={`absolute ${isRTL ? 'left-0' : 'right-0'} mt-2 w-64 rounded-2xl bg-white p-2 shadow-2xl border border-slate-200 z-50 animate-in fade-in slide-in-from-top-2`}>
              <div className={`px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 ${isRTL ? 'text-right' : 'text-left'}`}>
                {isRTL ? 'اکاؤنٹ تبدیل کریں' : 'Quick Role Switch'}
              </div>
              {TEST_USERS.map((u) => (
                <button
                  key={u.role}
                  onClick={() => handleQuickSwitch(u.role)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between hover:bg-orange-50/60 transition cursor-pointer ${
                    role === u.role ? 'bg-orange-50 font-bold text-orange-950' : 'text-slate-700'
                  }`}
                >
                  <div className={isRTL ? 'text-right' : 'text-left'}>
                    <div className="font-semibold">{u.label}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{u.username}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${u.badge}`}>
                    {u.role.split('_')[0]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {hasPageAccess('settings') && (
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            title="System Settings"
          >
            <Settings className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 hover:text-rose-800 border border-rose-200/80 font-bold text-xs transition cursor-pointer shadow-2xs"
          title="Logout from session and return to Login page"
        >
          <LogOut className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
          <span className="hidden sm:inline-block">{t('logout') || 'Logout'}</span>
        </button>
      </div>
    </header>
  );
};
