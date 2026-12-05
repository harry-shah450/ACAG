import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Globe } from 'lucide-react';

export const LanguageToggle = ({ className = '', size = 'md' }) => {
  const { language, setLanguage, isRTL } = useLanguage();

  return (
    <div className={`inline-flex items-center rounded-md bg-[#F0F3FF] p-0.5 border border-[#BFC9BE] shrink-0 select-none ${className}`}>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs transition cursor-pointer ${
          language === 'en'
            ? 'bg-[#00512C] text-white font-semibold'
            : 'text-[#3F4941] hover:text-[#111C2D] hover:bg-[#FBF9F8] font-medium'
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
            ? 'bg-[#00512C] text-white font-semibold'
            : 'text-[#3F4941] hover:text-[#111C2D] hover:bg-[#FBF9F8] font-medium'
        }`}
        title="اردو میں تبدیل کریں"
      >
        <span className="font-semibold">اردو</span>
      </button>
    </div>
  );
};
