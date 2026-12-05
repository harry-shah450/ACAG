import React from 'react';

/**
 * Renders an aligned bilingual field label:
 * English on the left end and Urdu on the opposite right end (never side-by-side in parentheses).
 */
export const BilingualLabel = ({
  en,
  ur,
  required = false,
  className = '',
  htmlFor,
}) => (
  <label
    htmlFor={htmlFor}
    dir="ltr"
    className={`flex items-baseline justify-between gap-2 text-[11px] font-bold text-[#111C2D] mb-1.5 w-full ${className}`}
  >
    <span className="uppercase tracking-wider text-left leading-tight">
      {en}
      {required && <span className="text-[#BA1A1A] ml-1">*</span>}
    </span>
    {ur && (
      <span
        dir="rtl"
        className="font-semibold text-[12px] normal-case tracking-normal text-[#3F4941] text-right leading-tight shrink-0"
      >
        {ur}
      </span>
    )}
  </label>
);

/**
 * Renders an aligned bilingual heading:
 * English title on the left end and Urdu title on the right end.
 */
export const BilingualTitle = ({
  en,
  ur,
  subtitle,
  enClassName = 'text-sm font-bold text-white',
  urClassName = 'text-xs font-semibold text-[#95E9B0]',
  subtitleClassName = 'text-[11px] text-[#95E9B0] mt-0.5',
}) => (
  <div className="flex-1 min-w-0">
    <div dir="ltr" className="flex items-baseline justify-between gap-4">
      <span className={enClassName}>{en}</span>
      {ur && (
        <span dir="rtl" className={`${urClassName} shrink-0 text-right`}>
          {ur}
        </span>
      )}
    </div>
    {subtitle && <p className={subtitleClassName}>{subtitle}</p>}
  </div>
);
