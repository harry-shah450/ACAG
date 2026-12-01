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
        return <ShieldAlert className="h-5 w-5 text-rose-600" />;
      case 'RECTIFICATION_ISSUED':
        return <CloudSun className="h-5 w-5 text-amber-600" />;
      case 'HANDOVER_READY':
        return <Home className="h-5 w-5 text-emerald-600" />;
      default:
        return <CheckCircle2 className="h-5 w-5 text-teal-600" />;
    }
  };

  const getBadgeStyle = (priority) => {
    if (priority === 'HIGH' || priority === 'Critical' || priority === 'High') {
      return 'bg-rose-50 text-rose-800 border-rose-200';
    }
    if (priority === 'LOW') {
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    }
    return 'bg-amber-50 text-amber-800 border-amber-200';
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
              {isRTL ? 'نظام کی اطلاعات و الرٹس کا مرکز' : 'System Notifications & Alerts Center'}
            </h1>
            {unreadCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-600 text-white shadow-xs">
                {unreadCount} {isRTL ? 'نئی' : 'Unread'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRTL
              ? 'فیلڈ معائنے، حفاظتی واقعات، ماحولیاتی انتباہات اور مکانات کی حیثیت کی حقیقی وقت اطلاعات'
              : 'Live database alerts covering field inspections, HSE safety incidents, ESS defects, and house status updates'}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="h-4 w-4 text-emerald-400" />
            <span>{isRTL ? 'تمام کو پڑھا ہوا نشان زد کریں' : 'Mark All as Read'}</span>
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200">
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
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
              filterType === tab.id
                ? 'bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 text-white shadow-md shadow-orange-500/20'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                  filterType === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filteredNotifs.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-2xs space-y-2">
            <Bell className="h-10 w-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-black text-slate-800">
              {isRTL ? 'کوئی اطلاع موجود نہیں' : 'No Notifications Found'}
            </h3>
            <p className="text-xs text-slate-400">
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
              className={`bg-white rounded-2xl p-4 sm:p-5 border transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer hover:shadow-md ${
                item.unread
                  ? 'border-orange-300 bg-orange-50/20 shadow-xs ring-1 ring-orange-100'
                  : 'border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start gap-4 flex-1">
                <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 shrink-0 mt-0.5">
                  {getTypeIcon(item.type)}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className={`text-sm font-black ${item.unread ? 'text-slate-900' : 'text-slate-700'}`}>
                      {item.title}
                    </h3>
                    {item.unread && (
                      <span className="h-2 w-2 rounded-full bg-rose-600 animate-ping" />
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black border uppercase ${getBadgeStyle(item.priority)}`}>
                      {item.priority}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                    {item.description}
                  </p>

                  <div className="flex items-center gap-3 text-[11px] font-bold text-slate-400 pt-0.5">
                    <span>{item.time}</span>
                    {item.house_id && (
                      <span className="font-mono text-orange-700 bg-orange-50 px-2 py-0.2 rounded-md border border-orange-200/60">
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
                  className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold rounded-xl transition cursor-pointer"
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
                    className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-emerald-600 hover:border-emerald-300 transition cursor-pointer"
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
