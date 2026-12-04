import React from 'react';

export const StatCard = ({ title, value, subtitle, icon: Icon, color = 'blue', trend }) => {
  const colorMap = {
    blue: { bg: 'bg-[#DBEAFE]', text: 'text-[#1D4ED8]', border: 'border-[#93C5FD]' },
    emerald: { bg: 'bg-[#DCFCE7]', text: 'text-[#15803D]', border: 'border-[#A7F3D0]' },
    amber: { bg: 'bg-[#FEF3C7]', text: 'text-[#B45309]', border: 'border-[#FCD34D]' },
    rose: { bg: 'bg-[#FEE2E2]', text: 'text-[#B91C1C]', border: 'border-[#FCA5A5]' },
    purple: { bg: 'bg-[#DBEAFE]', text: 'text-[#1D4ED8]', border: 'border-[#93C5FD]' },
  };

  const scheme = colorMap[color] || colorMap.blue;

  return (
    <div className="bg-white rounded-lg border border-[#CBD5E1] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[#064E3B] transition">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{title}</span>
        {Icon && (
          <div className={`p-1.5 rounded-md ${scheme.bg} ${scheme.text}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      <div className="mt-2.5 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-[#0F172A]">{value}</span>
        {trend && (
          <span className={`text-xs font-semibold ${trend > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
            {trend > 0 ? `+${trend}%` : `${trend}%`}
          </span>
        )}
      </div>
      {subtitle && <p className="mt-1 text-xs text-[#64748B]">{subtitle}</p>}
    </div>
  );
};

export const ProgressBar = ({ progress = 0, color = 'blue', showLabel = true, size = 'md' }) => {
  const clamped = Math.min(Math.max(progress, 0), 100);

  const colorClasses = {
    blue: 'bg-[#1D4ED8]',
    emerald: 'bg-[#15803D]',
    amber: 'bg-[#B45309]',
    rose: 'bg-[#B91C1C]',
  };

  const sizeClasses = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-4',
  };

  return (
    <div className="w-full">
      {showLabel && (
        <div className="flex justify-between items-center mb-1 text-xs font-medium text-slate-600">
          <span>Progress</span>
          <span>{clamped.toFixed(1)}%</span>
        </div>
      )}
      <div className={`w-full bg-slate-100 rounded-full overflow-hidden ${sizeClasses[size]}`}>
        <div
          className={`${colorClasses[color] || colorClasses.blue} ${sizeClasses[size]} rounded-full transition-all duration-500`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};
