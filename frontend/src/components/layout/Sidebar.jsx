import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import {
  LayoutDashboard,
  Home,
  ClipboardCheck,
  ClipboardList,
  KeyRound,
  HardHat,
  ShieldAlert,
  CloudSun,
  MapPin,
  Cpu,
  BarChart3,
  UserCog,
  Bell,
  Settings,
  ChevronRight,
  LogOut,
  ChevronLeft,
  X,
} from 'lucide-react';

export const Sidebar = ({ mobileMenuOpen = false, setMobileMenuOpen }) => {
  const { user, logout } = useAuth();
  const { t, isRTL } = useLanguage();
  const { notifications, safetyIssues, aiHazards, houses } = useDashboardData();
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (mobileMenuOpen && setMobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      console.error('Logout error', e);
    } finally {
      navigate('/login');
    }
  };

  const unreadNotifsCount = notifications?.filter((n) => n.unread)?.length || 0;
  const criticalSafetyCount = safetyIssues?.filter((s) => s.severity === 'Critical' && s.status === 'Open')?.length || 0;
  const pendingAiCount = aiHazards?.filter((a) => a.status === 'Pending Review')?.length || 0;

  const allNavItems = [
    { pageKey: 'dashboard', label: t('navDashboard'), path: '/', icon: LayoutDashboard, exact: true },
    { pageKey: 'houses', label: t('navHouses'), path: '/houses', icon: Home, badge: houses?.length ? `${houses.length}` : null, badgeColor: 'bg-[#A1F5BB] text-[#00512C]' },
    { pageKey: 'engineer-visits', label: t('navEngineerVisits'), path: '/engineer-visits', icon: ClipboardCheck },
    { pageKey: 'review-queue', label: t('navReviewQueue'), path: '/review-queue', icon: ClipboardList },
    { pageKey: 'handover', label: t('navHandover'), path: '/handover', icon: KeyRound },
    { pageKey: 'engineers', label: t('navEngineers'), path: '/engineers', icon: HardHat },
    { pageKey: 'safety', label: t('navSafetyManagement'), path: '/safety', icon: ShieldAlert, badge: criticalSafetyCount > 0 ? `${criticalSafetyCount}` : null, badgeColor: 'bg-[#FFDAD6] text-[#BA1A1A]' },
    { pageKey: 'environmental', label: t('navEnvironmentalMonitoring'), path: '/environmental', icon: CloudSun },
    { pageKey: 'ai-hazards', label: t('navAiHazards'), path: '/ai-hazards', icon: Cpu, badge: pendingAiCount > 0 ? `${pendingAiCount}` : null, badgeColor: 'bg-[#FFDCBD] text-[#895000]' },
    { pageKey: 'gis-map', label: t('navGisMap'), path: '/gis-map', icon: MapPin },
    { pageKey: 'reports', label: t('navReportsAnalytics'), path: '/reports', icon: BarChart3 },
    { pageKey: 'users', label: t('navUsers'), path: '/users', icon: UserCog },
    { pageKey: 'notifications', label: t('navNotifications'), path: '/notifications', icon: Bell, badge: unreadNotifsCount > 0 ? `${unreadNotifsCount}` : null, badgeColor: 'bg-[#BA1A1A] text-white' },
    { pageKey: 'settings', label: t('navSettings'), path: '/settings', icon: Settings },
  ];

  const navItems = allNavItems;
  const displayName = user?.name || user?.username || (isRTL ? 'ایڈمن صارف' : 'Portal Admin');
  const initials = (displayName || 'PA').slice(0, 2).toUpperCase();

  const renderNavList = (isMobileDrawer = false) => {
    const isCollapsedDesktop = collapsed && !isMobileDrawer;
    return (
      <nav className="space-y-1">
        {navItems.map((item, idx) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={idx}
              to={item.path}
              end={item.exact}
              title={isCollapsedDesktop ? item.label : undefined}
              onClick={() => {
                if (isMobileDrawer && setMobileMenuOpen) {
                  setMobileMenuOpen(false);
                }
              }}
              className={({ isActive }) =>
                `min-h-[38px] py-1.5 flex items-center rounded-[6px] text-[13px] font-medium transition cursor-pointer group ${
                  isCollapsedDesktop ? 'justify-center px-0' : 'justify-between px-3'
                } ${
                  isActive
                    ? 'bg-[#00512C] text-white font-semibold'
                    : 'text-[#3F4941] hover:bg-[#FBF9F8] hover:text-[#111C2D]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className={`flex items-center min-w-0 ${isCollapsedDesktop ? 'justify-center' : 'gap-2.5'}`}>
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-[#3F4941] group-hover:text-[#111C2D]'}`} />
                    {!isCollapsedDesktop && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </div>

                  {!isCollapsedDesktop && item.badge && (
                    <span
                      className={`h-4.5 min-w-[18px] px-1.5 rounded text-[10px] font-bold flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-white/20 text-white' : (item.badgeColor || 'bg-[#FBF9F8] text-[#3F4941]')
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    );
  };

  return (
    <>
      <aside
        dir={isRTL ? 'rtl' : 'ltr'}
        className={`hidden md:flex ${
          collapsed ? 'w-[72px]' : 'w-[244px]'
        } shrink-0 border-r border-[#BFC9BE] bg-white h-full flex-col justify-between p-3 transition-all duration-200 select-none z-30`}
      >
        <div className="space-y-3 overflow-y-auto overflow-x-hidden sidebar-scrollbar min-h-0 flex-1">
          <div
            dir="ltr"
            className={`flex pb-2.5 border-b border-[#E8EEFF] shrink-0 ${
              collapsed ? 'flex-col items-center gap-2' : 'items-center justify-between px-1'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/favicon.svg?v=acag"
                alt="Apni Chhat Apna Ghar"
                onClick={() => collapsed && setCollapsed(false)}
                className={`h-8 w-8 rounded-md shrink-0 ${collapsed ? 'cursor-pointer' : ''}`}
              />
              {!collapsed && (
                <div className={`overflow-hidden ${isRTL ? 'leading-snug py-0.5 text-right' : 'leading-tight'}`}>
                  <div className="text-xs font-bold tracking-tight text-[#111C2D] truncate">
                    {t('brandTitle')}
                  </div>
                  <div className="text-[10.5px] font-semibold text-[#0F6B3E] truncate">
                    {t('brandSubtitle')}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className={`${
                collapsed
                  ? 'w-9 h-7 flex items-center justify-center rounded-md border border-[#E8EEFF] bg-[#F0F3FF] hover:bg-[#F0F3FF] hover:border-[#95E9B0] text-[#3F4941] hover:text-[#00512C]'
                  : 'p-1 rounded text-[#6F7A70] hover:text-[#111C2D] hover:bg-[#FBF9F8]'
              } transition cursor-pointer shrink-0`}
              title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>

          {renderNavList(false)}
        </div>

        <div className="pt-2.5 border-t border-[#E8EEFF] bg-white shrink-0">
          {!collapsed ? (
            <div className="flex items-center justify-between p-2 rounded-md bg-[#F0F3FF] border border-[#BFC9BE]">
              <div className="flex items-center gap-2 overflow-hidden">
                <div className="h-8 w-8 rounded-full bg-[#00512C] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className={`overflow-hidden leading-snug ${isRTL ? 'text-right py-0.5' : 'text-left'}`}>
                  <div className="text-xs font-semibold text-[#111C2D] truncate">
                    {displayName}
                  </div>
                  <div className="text-[10.5px] text-[#0F6B3E] font-semibold truncate">
                    {t('superAdmin')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 text-[#6F7A70] hover:text-[#BA1A1A] hover:bg-[#FFDAD6] rounded transition cursor-pointer"
                title={t('logout')}
              >
                <LogOut className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div
                className="h-8 w-8 rounded-full bg-[#00512C] text-white text-xs font-bold flex items-center justify-center"
                title={displayName}
              >
                {initials}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 text-[#6F7A70] hover:text-[#BA1A1A] hover:bg-[#FFDAD6] rounded transition cursor-pointer"
                title={t('logout')}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {mobileMenuOpen && (
        <div dir="ltr" className="fixed inset-0 z-50 md:hidden flex justify-start">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileMenuOpen?.(false)}
          />

          <div
            dir={isRTL ? 'rtl' : 'ltr'}
            className="fixed top-0 bottom-0 left-0 flex flex-col justify-between w-[250px] max-w-[85vw] bg-white h-full p-3 border-r border-[#BFC9BE] shadow-xl z-50"
          >
            <div className="space-y-3 overflow-y-auto overflow-x-hidden sidebar-scrollbar pr-0.5 min-h-0 flex-1">
              <div dir="ltr" className="flex items-center justify-between pb-2.5 border-b border-[#E8EEFF]">
                <div className="flex items-center gap-2 overflow-hidden">
                  <img
                    src="/favicon.svg?v=acag"
                    alt="Apni Chhat Apna Ghar"
                    className="h-8 w-8 rounded-md shrink-0"
                  />
                  <div className={`overflow-hidden ${isRTL ? 'leading-snug py-0.5 text-right' : 'leading-tight'}`}>
                    <div className="text-xs font-bold text-[#111C2D] truncate">
                      {t('brandTitle')}
                    </div>
                    <div className="text-[10.5px] font-semibold text-[#0F6B3E] truncate">
                      {t('brandSubtitle')}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen?.(false)}
                  className="p-1 rounded text-[#6F7A70] hover:text-[#111C2D] hover:bg-[#FBF9F8] transition cursor-pointer"
                  title="Close Menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {renderNavList(true)}
            </div>

            <div className="pt-2.5 border-t border-[#E8EEFF] bg-white">
              <div className="flex items-center justify-between p-2 rounded-md bg-[#F0F3FF] border border-[#BFC9BE]">
                <div className="flex items-center gap-2 overflow-hidden">
                  <div className="h-8 w-8 rounded-full bg-[#00512C] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                  <div className={`overflow-hidden leading-snug ${isRTL ? 'text-right py-0.5' : 'text-left'}`}>
                    <div className="text-xs font-semibold text-[#111C2D] truncate">
                      {displayName}
                    </div>
                    <div className="text-[10.5px] text-[#0F6B3E] font-semibold truncate">
                      {t('superAdmin')}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-1.5 text-[#6F7A70] hover:text-[#BA1A1A] hover:bg-[#FFDAD6] rounded transition cursor-pointer"
                  title={t('logout')}
                >
                  <LogOut className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
