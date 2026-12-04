import React from 'react';

export const Card = ({ children, className = '', title, subtitle, action }) => {
  return (
    <div className={`bg-white rounded-lg border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 bg-white">
          <div>
            {title && <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>}
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
};
