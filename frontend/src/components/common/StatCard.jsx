import React from 'react';

export const StatCard = ({ title, value, subtitle, icon: Icon, color = 'blue', trend }) => {
  const colorMap = {
    blue: { bg: 'bg-[#D7E3F9]', text: 'text-[#2563EB]', border: 'border-[#D7E3F9]' },
    emerald: { bg: 'bg-[#A1F5BB]', text: 'text-[#0F6B3E]', border: 'border-[#95E9B0]' },
    amber: { bg: 'bg-[#FFDCBD]', text: 'text-[#895000]', border: 'border-[#FCD34D]' },
    rose: { bg: 'bg-[#FFDAD6]', text: 'text-[#BA1A1A]', border: 'border-[#BA1A1A]/35' },
    purple: { bg: 'bg-[#D7E3F9]', text: 'text-[#2563EB]', border: 'border-[#D7E3F9]' },
  };

  const scheme = colorMap[color] || colorMap.blue;

  return (
    <div className="bg-white rounded-lg border border-[#BFC9BE] p-4 shadow-[0_4px_12px_rgba(0,0,0,0.05)] hover:border-[#00512C] transition">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6F7A70]">{title}</span>
        {Icon && (
          <div className={`p-1.5 rounded-md ${scheme.bg} ${scheme.text}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      <div className="mt-2.5 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-[#111C2D]">{value}</span>
        {trend && (
          <span className={`text-xs font-semibold ${trend > 0 ? 'text-[#0F6B3E]' : 'text-[#BA1A1A]'}`}>
            {trend > 0 ? `+${trend}%` : `${trend}%`}
          </span>
        )}
      </div>
      {subtitle && <p className="mt-1 text-xs text-[#6F7A70]">{subtitle}</p>}
    </div>
  );
};

export const ProgressBar = ({ progress = 0, color = 'blue', showLabel = true, size = 'md' }) => {
  const clamped = Math.min(Math.max(progress, 0), 100);

  const colorClasses = {
    blue: 'bg-[#2563EB]',
    emerald: 'bg-[#0F6B3E]',
    amber: 'bg-[#895000]',
    rose: 'bg-[#BA1A1A]',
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
