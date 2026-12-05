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
        return <ShieldAlert className="h-4 w-4 text-[#BA1A1A]" />;
      case 'RECTIFICATION_ISSUED':
        return <CloudSun className="h-4 w-4 text-[#895000]" />;
      case 'HANDOVER_READY':
        return <Home className="h-4 w-4 text-[#0F6B3E]" />;
      default:
        return <CheckCircle2 className="h-4 w-4 text-[#00512C]" />;
    }
  };

  return (
    <header className="sticky top-0 z-40 flex min-h-[56px] w-full items-center justify-between gap-3 border-b border-[#BFC9BE] bg-white px-3 sm:px-5 py-1.5 shadow-[0_4px_12px_rgba(0,0,0,0.05)] shrink-0">
      {/* Left: Official ACAG / Govt of Punjab Logo & Subtitle */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen?.(!mobileMenuOpen)}
          className="md:hidden p-1.5 rounded-md text-[#3F4941] hover:text-[#111C2D] hover:bg-[#FBF9F8] transition cursor-pointer shrink-0"
          title="Toggle Navigation Menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/favicon.svg?v=acag"
            alt="Apni Chhat Apna Ghar"
            className="h-8 w-8 rounded-md shrink-0"
          />
          <div className={`overflow-hidden min-w-0 ${isRTL ? 'leading-snug py-0.5 text-right' : 'leading-tight'}`}>
            <span className="text-xs font-bold text-[#111C2D] tracking-tight block truncate max-w-[160px] sm:max-w-none">
              {t('brandSubtitle')}
            </span>
            <span className="text-[10.5px] text-[#3F4941] font-medium hidden sm:block truncate">
              {isRTL ? 'حکومت پنجاب • ہاؤسنگ مینجمنٹ پورٹل' : 'Government of Punjab • Housing Management Portal'}
            </span>
          </div>
        </div>
      </div>

      {/* Center: Compact Rounded Search Bar */}
      <div className="hidden md:flex flex-1 justify-center max-w-md mx-auto">
        <div className="relative w-full" ref={searchRef}>
          <Search className={`h-3.5 w-3.5 text-[#6F7A70] absolute ${isRTL ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 pointer-events-none`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) {
                setSearchOpen(false);
                if (hasPageAccess('houses')) {
                  navigate('/houses');
                }
              }
            }}
            placeholder={isRTL ? 'مکانات، انجینئرز، دورے تلاش کریں...' : 'Search houses, engineers, visits, safety...'}
            className={`w-full ${isRTL ? 'pr-9 pl-8 text-right' : 'pl-8 pr-7'} h-9 text-xs bg-[#F0F3FF] border border-[#BFC9BE] rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00512C]/20 focus:border-[#00512C] text-[#111C2D] placeholder:text-[#6F7A70] transition`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute ${isRTL ? 'left-2.5' : 'right-2.5'} top-1/2 -translate-y-1/2 text-[#6F7A70] hover:text-[#111C2D] text-xs font-bold cursor-pointer`}
            >
              ✕
            </button>
          )}

          {searchOpen && (
            <div className={`absolute ${isRTL ? 'right-0' : 'left-0'} mt-1.5 w-full max-h-[75vh] overflow-y-auto rounded-lg bg-white p-2 shadow-lg border border-[#BFC9BE] z-50 space-y-2`}>
              {searchResults.totalCount === 0 ? (
                <div className="p-4 text-center text-[#6F7A70] text-xs font-medium">
                  {isRTL ? `"${searchQuery}" کے لیے کوئی ریکارڈ نہیں ملا` : `No records found matching "${searchQuery}"`}
                </div>
              ) : (
                <>
                  {searchResults.houses.length > 0 && (
                    <div>
                      <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6F7A70]">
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
                          className="w-full text-left p-2 rounded-md hover:bg-[#F0F3FF] transition flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <div className="text-xs font-semibold text-[#111C2D] group-hover:text-[#00512C]">{h.id} — {h.ownerName}</div>
                            <div className="text-[10.5px] text-[#6F7A70]">{h.district}, {h.division} • {h.stage}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0]">
                            {h.progressPct}%
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.engineers.length > 0 && (
                    <div className="pt-1 border-t border-[#E8EEFF]">
                      <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6F7A70]">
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
                          className="w-full text-left p-2 rounded-md hover:bg-[#F0F3FF] transition flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <div className="text-xs font-semibold text-[#111C2D] group-hover:text-[#00512C]">{e.name}</div>
                            <div className="text-[10.5px] text-[#6F7A70]">{e.pecNo} • {e.assignedDivision}{e.assignedDistrict ? ` (${e.assignedDistrict})` : ''}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#D7E3F9] text-[#535F71] border border-[#D7E3F9]">
                            {e.completedVisits || 0} {isRTL ? 'دورے' : 'Visits'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.visits.length > 0 && (
                    <div className="pt-1 border-t border-[#E8EEFF]">
                      <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6F7A70]">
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
                          className="w-full text-left p-2 rounded-md hover:bg-[#F0F3FF] transition flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <div className="text-xs font-semibold text-[#111C2D] group-hover:text-[#00512C]">{v.visitCode} — {v.engineerName}</div>
                            <div className="text-[10.5px] text-[#6F7A70]">{v.houseId} • {v.stage}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#FFDCBD] text-[#895000] border border-[#FCD34D]">
                            {v.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.safety.length > 0 && (
                    <div className="pt-1 border-t border-[#E8EEFF]">
                      <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6F7A70]">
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
                          className="w-full text-left p-2 rounded-md hover:bg-[#F0F3FF] transition flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <div className="text-xs font-semibold text-[#111C2D] group-hover:text-[#00512C]">{s.id} — {s.issueType}</div>
                            <div className="text-[10.5px] text-[#6F7A70]">{s.houseId} • {s.assignedEngineer}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/35">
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
      </div>

      {/* Right: Alerts, Language Toggle, Role Pill, Settings, Sign Out */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
            className={`relative p-1.5 rounded-md border transition cursor-pointer ${
              notifDropdownOpen
                ? 'bg-[#F0F3FF] border-[#95E9B0] text-[#00512C]'
                : 'border-transparent text-[#3F4941] hover:bg-[#FBF9F8] hover:text-[#111C2D]'
            }`}
            title="System Alerts & Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-[#BA1A1A] ring-2 ring-white" />
            )}
          </button>

          {notifDropdownOpen && (
            <div className={`absolute ${isRTL ? 'left-0 sm:left-auto sm:right-0' : 'right-0'} mt-1.5 w-[calc(100vw-32px)] max-w-sm sm:w-80 sm:max-w-none rounded-lg bg-white p-3 shadow-lg border border-[#BFC9BE] z-50`}>
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E8EEFF] px-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#111C2D]">{t('navNotifications')}</span>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded bg-[#FFDAD6] text-[#BA1A1A] text-[10px] font-bold">
                      {unreadCount} {isRTL ? 'نئی' : 'unread'}
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-[11px] font-semibold text-[#00512C] hover:text-[#0F6B3E] cursor-pointer flex items-center gap-1"
                  >
                    <Check className="h-3 w-3" />
                    <span>{isRTL ? 'سب پڑھا ہوا نشان زد کریں' : 'Mark all read'}</span>
                  </button>
                )}
              </div>

              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {notifications.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#6F7A70] font-medium">
                    {isRTL ? 'ابھی تک کوئی اطلاع نہیں ہے۔' : 'No notifications recorded yet.'}
                  </div>
                ) : (
                  notifications.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      onClick={() => markNotificationRead(item.id)}
                      className={`p-2.5 rounded-md border transition flex items-start gap-2.5 cursor-pointer ${
                        item.unread
                          ? 'bg-[#F0F3FF] border-[#95E9B0]'
                          : 'bg-white border-[#E8EEFF] hover:bg-[#F0F3FF]'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0 p-1.5 rounded bg-[#FBF9F8]">
                        {getNotificationIcon(item.type)}
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <div className="text-xs font-semibold text-[#111C2D] truncate">
                          {item.title}
                        </div>
                        <p className="text-[11px] text-[#3F4941] line-clamp-1 mt-0.5">
                          {item.description}
                        </p>
                        <div className="text-[10px] text-[#6F7A70] mt-1">
                          {item.time} {item.house_id && `• ${item.house_id}`}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {hasPageAccess('notifications') && (
                <div className="pt-2 mt-2 border-t border-[#E8EEFF]">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifDropdownOpen(false);
                      navigate('/notifications');
                    }}
                    className="w-full py-1.5 text-center text-xs font-semibold text-[#00512C] hover:text-white bg-[#F0F3FF] hover:bg-[#00512C] border border-[#95E9B0] rounded-md transition flex items-center justify-center gap-1 cursor-pointer"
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
            className="flex items-center gap-1.5 rounded-md border border-[#BFC9BE] bg-[#F0F3FF] px-2.5 py-1 text-xs font-medium text-[#3F4941] hover:bg-[#FBF9F8] transition cursor-pointer"
            title="Switch account"
          >
            <RefreshCw className={`h-3 w-3 text-[#6F7A70] ${switching ? 'animate-spin' : ''}`} />
            <span className="text-[11px] text-[#6F7A70]">{t('switchRole')}</span>
            <span className="font-bold text-[#00512C]">
              {isRTL
                ? user?.role === 'FIELD_ENGINEER' ? 'فیلڈ انجینئر' : user?.role === 'BACKEND_REVIEW_ENGINEER' ? 'ریویو انجینئر' : 'سپر ایڈمن'
                : (user?.role?.split('_')[0] || 'ADMIN')}
            </span>
            <ChevronDown className="h-3 w-3 text-[#6F7A70]" />
          </button>

          {roleDropdownOpen && (
            <div className={`absolute ${isRTL ? 'left-0' : 'right-0'} mt-1.5 w-64 rounded-lg bg-white p-1.5 shadow-lg border border-[#BFC9BE] z-50`}>
              <div className={`px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6F7A70] ${isRTL ? 'text-right' : 'text-left'}`}>
                {isRTL ? 'اکاؤنٹ تبدیل کریں' : 'Quick Role Switch'}
              </div>
              {TEST_USERS.map((u) => (
                <button
                  key={u.role}
                  onClick={() => handleQuickSwitch(u.role)}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-xs flex items-center justify-between transition cursor-pointer ${
                    role === u.role ? 'bg-[#F0F3FF] font-semibold text-[#00512C]' : 'text-[#3F4941] hover:bg-[#FBF9F8]'
                  }`}
                >
                  <div className={isRTL ? 'text-right' : 'text-left'}>
                    <div className="font-semibold">{u.label}</div>
                    <div className="text-[10px] text-[#6F7A70] font-mono">{u.username}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${u.badge}`}>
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
            className="p-1.5 rounded-md text-[#3F4941] hover:bg-[#FBF9F8] hover:text-[#111C2D] transition cursor-pointer"
            title="System Settings"
          >
            <Settings className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white hover:bg-[#FFDAD6] text-[#111C2D] hover:text-[#BA1A1A] border border-[#BFC9BE] hover:border-[#BA1A1A]/35 font-semibold text-xs transition cursor-pointer"
          title="Logout from session and return to Login page"
        >
          <LogOut className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
          <span className="hidden sm:inline-block">{t('logout') || 'Sign Out'}</span>
        </button>
      </div>
    </header>
  );
};
