import React from 'react';

export const Card = ({ children, className = '', title, subtitle, action }) => {
  return (
    <div className={`bg-white rounded-lg border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] overflow-hidden ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between border-b border-[#E8EEFF] px-5 py-3.5 bg-white">
          <div>
            {title && <h3 className="text-sm font-semibold text-[#111C2D]">{title}</h3>}
            {subtitle && <p className="text-xs text-[#6F7A70] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
};
