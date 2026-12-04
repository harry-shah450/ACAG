import React from 'react';

export const Badge = ({ children, variant = 'default', size = 'md', className = '' }) => {
  const variantStyles = {
    default: 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]',
    primary: 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]',
    success: 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]',
    warning: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
    danger: 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]',
    purple: 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]',
    info: 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]',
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
