import React from 'react';
import { Loader2 } from 'lucide-react';

export const Spinner = ({ size = 'md', className = '', message }) => {
  const sizeMap = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-10 w-10',
  };

  const hasCustomColor = /\btext-/.test(className);
  const iconColor = hasCustomColor ? 'text-current' : 'text-[#00512C]';
  const defaultPad = size === 'sm' && !message ? 'p-0 inline-flex' : 'p-6 flex flex-col';

  return (
    <div className={`${defaultPad} items-center justify-center ${className}`}>
      <Loader2 className={`animate-spin ${iconColor} ${sizeMap[size] || sizeMap.md}`} />
      {message && <p className="mt-2 text-xs font-semibold text-[#3F4941]">{message}</p>}
    </div>
  );
};
