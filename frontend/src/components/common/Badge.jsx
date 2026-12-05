import React from 'react';

export const Badge = ({ children, variant = 'default', size = 'md', className = '' }) => {
  const variantStyles = {
    default: 'bg-[#F0F3FF] text-[#3F4941] border-[#BFC9BE]',
    primary: 'bg-[#D7E3F9] text-[#535F71] border-[#D7E3F9]',
    success: 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]',
    warning: 'bg-[#FFDCBD] text-[#895000] border-[#FCD34D]',
    danger: 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35',
    purple: 'bg-[#D7E3F9] text-[#535F71] border-[#D7E3F9]',
    info: 'bg-[#D7E3F9] text-[#535F71] border-[#D7E3F9]',
  };

  const sizeStyles = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-xs font-medium',
    lg: 'px-3 py-1.5 text-sm font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border ${variantStyles[variant] || variantStyles.default} ${sizeStyles[size]} ${className}`}
    >
      {children}
    </span>
  );
};
