import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Globe } from 'lucide-react';

export const LanguageToggle = ({ className = '', size = 'md' }) => {
  const { language, setLanguage, isRTL } = useLanguage();

  return (
    <div className={`inline-flex items-center rounded-md bg-[#F8FAFC] p-0.5 border border-[#CBD5E1] shrink-0 select-none ${className}`}>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs transition cursor-pointer ${
          language === 'en'
            ? 'bg-[#064E3B] text-white font-semibold'
            : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] font-medium'
        }`}
        title="Switch to English"
      >
        <span className="hidden xs:inline">EN</span>
        <span className="xs:hidden">EN</span>
      </button>

      <button
        type="button"
        onClick={() => setLanguage('ur')}
        className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs transition cursor-pointer ${
          language === 'ur'
            ? 'bg-[#064E3B] text-white font-semibold'
            : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] font-medium'
        }`}
        title="اردو میں تبدیل کریں"
      >
        <span className="font-semibold">اردو</span>
      </button>
    </div>
  );
};
