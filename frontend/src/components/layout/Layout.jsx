import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { Spinner } from '../common/Spinner';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';

export const Layout = () => {
  const { t, isRTL } = useLanguage();
  const { loading, houses } = useDashboardData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const mainScrollerRef = useRef(null);

  // Smoothly reset main content scroll position to top whenever switching routes/tabs
  useEffect(() => {
    if (mainScrollerRef.current) {
      mainScrollerRef.current.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-screen h-[100dvh] bg-[#F1F5F9] flex flex-col w-full max-w-[100vw] overflow-hidden text-[#0F172A]">
      {/* Top Fixed Navbar */}
      <Navbar
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
      />
      
      {/* Middle App Shell: Fixed Left Sidebar + Scrollable Main Content */}
      <div dir="ltr" className="flex flex-1 items-stretch w-full min-w-0 overflow-hidden relative">
        <Sidebar
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />
        
        <div
          dir={isRTL ? 'rtl' : 'ltr'}
          ref={mainScrollerRef}
          id="main-content-scroller"
          className="flex-1 flex flex-col h-full overflow-y-auto overflow-x-hidden custom-scrollbar bg-[#F1F5F9]"
        >
          <main className="flex-1 p-3 sm:p-4 lg:p-5 max-w-[1680px] 2xl:max-w-[1920px] mx-auto w-full min-w-0 relative">
            {loading && houses.length === 0 ? (
              <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] py-16 flex items-center justify-center">
                <Spinner
                  size="lg"
                  message={isRTL ? 'ڈیٹا بیس سے ریکارڈ لوڈ ہو رہے ہیں...' : 'Loading portal data from database...'}
                />
              </div>
            ) : (
              <Outlet />
            )}
            {loading && houses.length > 0 && (
              <div className="fixed bottom-4 right-4 z-[180] bg-white border border-[#064E3B] rounded-lg shadow-md px-3 py-1.5 flex items-center gap-2 text-xs font-semibold text-[#064E3B]">
                <Spinner size="sm" className="!p-0" />
                <span>{isRTL ? 'تازہ ہو رہا ہے...' : 'Refreshing data...'}</span>
              </div>
            )}
          </main>

          {/* Official Government Footer Bar */}
          <footer className="bg-[#0F172A] text-white py-2.5 px-4 sm:px-6 text-xs border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 w-full shrink-0">
            <div className={`font-medium flex items-center gap-2 ${isRTL ? 'text-right' : 'text-left'}`}>
              <span className="inline-block h-2 w-2 rounded-full bg-[#FBBF24]" />
              <span className="text-[#FBBF24] font-semibold">{t('copyright')}</span>
            </div>
            <div className="text-[11px] text-slate-300 font-mono shrink-0">
              ACAG CMIS v1.0 &bull; <span className="text-[#FBBF24]">Government of Punjab</span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};

