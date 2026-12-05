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
        return <ShieldAlert className="h-4.5 w-4.5 text-[#BA1A1A]" />;
      case 'RECTIFICATION_ISSUED':
        return <CloudSun className="h-4.5 w-4.5 text-[#895000]" />;
      case 'HANDOVER_READY':
        return <Home className="h-4.5 w-4.5 text-[#0F6B3E]" />;
      default:
        return <CheckCircle2 className="h-4.5 w-4.5 text-[#00512C]" />;
    }
  };

  const getBadgeStyle = (priority) => {
    if (priority === 'HIGH' || priority === 'Critical' || priority === 'High') {
      return 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35';
    }
    if (priority === 'LOW') {
      return 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]';
    }
    return 'bg-[#FFDCBD] text-[#895000] border-[#FCD34D]';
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
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-white tracking-tight">
              {isRTL ? 'نظام کی اطلاعات و الرٹس کا مرکز' : 'System Notifications & Alerts Center'}
            </h1>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#BA1A1A] text-white">
                {unreadCount} {isRTL ? 'نئی' : 'Unread'}
              </span>
            )}
          </div>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {isRTL
              ? 'فیلڈ معائنے، حفاظتی واقعات، ماحولیاتی انتباہات اور مکانات کی حیثیت کی حقیقی وقت اطلاعات'
              : 'Live database alerts covering field inspections, HSE safety incidents, ESS defects, and house status updates'}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="px-3.5 py-1.5 bg-white hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold rounded-md transition flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Check className="h-3.5 w-3.5 text-[#0F6B3E]" />
            <span>{isRTL ? 'تمام کو پڑھا ہوا نشان زد کریں' : 'Mark All as Read'}</span>
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#BFC9BE]">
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
                ? 'bg-[#00512C] text-white'
                : 'bg-white border border-[#BFC9BE] text-[#3F4941] hover:bg-[#FBF9F8]'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                  filterType === tab.id ? 'bg-white/20 text-white' : 'bg-[#FBF9F8] text-[#3F4941]'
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
          <div className="bg-white rounded-[8px] p-12 text-center border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-2">
            <Bell className="h-9 w-9 text-[#BFC9BE] mx-auto" />
            <h3 className="text-sm font-bold text-[#111C2D]">
              {isRTL ? 'کوئی اطلاع موجود نہیں' : 'No Notifications Found'}
            </h3>
            <p className="text-xs text-[#6F7A70]">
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
              className={`bg-white rounded-[8px] p-4 border transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer hover:border-[#00512C] ${
                item.unread
                  ? 'border-[#00512C] bg-[#F0F3FF]/50'
                  : 'border-[#BFC9BE]'
              }`}
            >
              <div className="flex items-start gap-3.5 flex-1">
                <div className="p-2 rounded-md bg-[#F0F3FF] border border-[#E8EEFF] shrink-0 mt-0.5">
                  {getTypeIcon(item.type)}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className={`text-sm font-semibold ${item.unread ? 'text-[#111C2D]' : 'text-[#3F4941]'}`}>
                      {item.title}
                    </h3>
                    {item.unread && (
                      <span className="h-2 w-2 rounded-full bg-[#BA1A1A]" />
                    )}
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border uppercase ${getBadgeStyle(item.priority)}`}>
                      {item.priority}
                    </span>
                  </div>

                  <p className="text-xs text-[#3F4941] leading-relaxed max-w-2xl">
                    {item.description}
                  </p>

                  <div className="flex items-center gap-3 text-[11px] font-medium text-[#6F7A70] pt-0.5">
                    <span>{item.time}</span>
                    {item.house_id && (
                      <span className="font-mono font-semibold text-[#00512C] bg-[#F0F3FF] px-2 py-0.5 rounded border border-[#95E9B0]">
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
                  className="px-3 py-1.5 bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold rounded-md transition cursor-pointer"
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
                    className="p-1.5 rounded-md bg-white border border-[#BFC9BE] text-[#3F4941] hover:text-[#0F6B3E] hover:border-[#0F6B3E] transition cursor-pointer"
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
