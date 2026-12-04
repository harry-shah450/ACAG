import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import {
  Bell,
  ShieldAlert,
  CloudSun,
  Home,
  CheckCircle2,
  Check,
  Filter
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const NotificationsCenter = () => {
  const { isRTL } = useLanguage();
  const { notifications, markNotificationRead, markAllNotificationsRead } = useDashboardData();
  const [filterType, setFilterType] = useState('ALL');
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => n.unread).length;

  const filteredNotifs = notifications.filter((n) => {
    if (filterType === 'UNREAD') return n.unread;
    if (filterType === 'SAFETY') return n.type === 'QUALITY_ISSUE' || n.type === 'RECTIFICATION_ISSUED';
    if (filterType === 'INSPECTIONS') return n.type === 'INSPECTION_SCHEDULED' || n.type === 'AI_VALIDATION_COMPLETE';
    if (filterType === 'HANDOVER') return n.type === 'HANDOVER_READY';
    return true;
  });

  const getTypeIcon = (type) => {
    switch (type) {
      case 'QUALITY_ISSUE':
        return <ShieldAlert className="h-4.5 w-4.5 text-[#B91C1C]" />;
      case 'RECTIFICATION_ISSUED':
        return <CloudSun className="h-4.5 w-4.5 text-[#B45309]" />;
      case 'HANDOVER_READY':
        return <Home className="h-4.5 w-4.5 text-[#15803D]" />;
      default:
        return <CheckCircle2 className="h-4.5 w-4.5 text-[#064E3B]" />;
    }
  };

  const getBadgeStyle = (priority) => {
    if (priority === 'HIGH' || priority === 'Critical' || priority === 'High') {
      return 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]';
    }
    if (priority === 'LOW') {
      return 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]';
    }
    return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]';
  };

  const handleActionClick = (item) => {
    markNotificationRead(item.id);
    if (item.type === 'QUALITY_ISSUE') {
      navigate('/safety');
    } else if (item.type === 'RECTIFICATION_ISSUED') {
      navigate('/engineer-visits');
    } else if (item.type === 'HANDOVER_READY') {
      navigate('/handover');
    } else {
      navigate('/houses');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#064E3B] rounded-[8px] px-5 py-3.5 border border-[#047857] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-white tracking-tight">
              {isRTL ? 'نظام کی اطلاعات و الرٹس کا مرکز' : 'System Notifications & Alerts Center'}
            </h1>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#B91C1C] text-white">
                {unreadCount} {isRTL ? 'نئی' : 'Unread'}
              </span>
            )}
          </div>
          <p className="text-xs text-emerald-100/90 mt-0.5">
            {isRTL
              ? 'فیلڈ معائنے، حفاظتی واقعات، ماحولیاتی انتباہات اور مکانات کی حیثیت کی حقیقی وقت اطلاعات'
              : 'Live database alerts covering field inspections, HSE safety incidents, ESS defects, and house status updates'}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="px-3.5 py-1.5 bg-white hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Check className="h-3.5 w-3.5 text-[#15803D]" />
            <span>{isRTL ? 'تمام کو پڑھا ہوا نشان زد کریں' : 'Mark All as Read'}</span>
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#CBD5E1]">
        {[
          { id: 'ALL', label: isRTL ? 'تمام اطلاعات' : 'All Notifications', count: notifications.length },
          { id: 'UNREAD', label: isRTL ? 'نئی / غیر خواندہ' : 'Unread Alerts', count: unreadCount },
          { id: 'SAFETY', label: isRTL ? 'سیفٹی و اصلاحی احکامات' : 'Safety & Rectification' },
          { id: 'INSPECTIONS', label: isRTL ? 'معائنہ و دورے' : 'Inspections & Houses' },
          { id: 'HANDOVER', label: isRTL ? 'مکان کی حوالگی' : 'Handover Updates' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterType(tab.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
              filterType === tab.id
                ? 'bg-[#064E3B] text-white'
                : 'bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                  filterType === tab.id ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-[#334155]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {filteredNotifs.length === 0 ? (
          <div className="bg-white rounded-[8px] p-12 text-center border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-2">
            <Bell className="h-9 w-9 text-[#CBD5E1] mx-auto" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              {isRTL ? 'کوئی اطلاع موجود نہیں' : 'No Notifications Found'}
            </h3>
            <p className="text-xs text-[#64748B]">
              {isRTL
                ? 'مکانات کی رجسٹریشن، معائنے یا سیفٹی واقعات پر خودکار اطلاعات یہاں محفوظ ہوں گی۔'
                : 'Alerts are created automatically in the database when houses, visits, or safety incidents are updated.'}
            </p>
          </div>
        ) : (
          filteredNotifs.map((item) => (
            <div
              key={item.id}
              onClick={() => handleActionClick(item)}
              className={`bg-white rounded-[8px] p-4 border transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer hover:border-[#064E3B] ${
                item.unread
                  ? 'border-[#064E3B] bg-[#ECFDF5]/50'
                  : 'border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-start gap-3.5 flex-1">
                <div className="p-2 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] shrink-0 mt-0.5">
                  {getTypeIcon(item.type)}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className={`text-sm font-semibold ${item.unread ? 'text-[#0F172A]' : 'text-[#334155]'}`}>
                      {item.title}
                    </h3>
                    {item.unread && (
                      <span className="h-2 w-2 rounded-full bg-[#B91C1C]" />
                    )}
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border uppercase ${getBadgeStyle(item.priority)}`}>
                      {item.priority}
                    </span>
                  </div>

                  <p className="text-xs text-[#475569] leading-relaxed max-w-2xl">
                    {item.description}
                  </p>

                  <div className="flex items-center gap-3 text-[11px] font-medium text-[#64748B] pt-0.5">
                    <span>{item.time}</span>
                    {item.house_id && (
                      <span className="font-mono font-semibold text-[#064E3B] bg-[#ECFDF5] px-2 py-0.5 rounded border border-[#A7F3D0]">
                        {item.house_id}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActionClick(item);
                  }}
                  className="px-3 py-1.5 bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold rounded-md transition cursor-pointer"
                >
                  {isRTL ? 'ماڈیول کھولیں' : 'Inspect Module'}
                </button>
                {item.unread && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      markNotificationRead(item.id);
                    }}
                    className="p-1.5 rounded-md bg-white border border-[#CBD5E1] text-[#475569] hover:text-[#15803D] hover:border-[#15803D] transition cursor-pointer"
                    title={isRTL ? 'پڑھا ہوا نشان زد کریں' : 'Mark as read'}
                  >
                    <Check className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
