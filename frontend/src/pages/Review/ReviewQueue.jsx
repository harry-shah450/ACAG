import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { reviewApi } from '../../api/endpoints';
import { PUNJAB_DIVISIONS } from '../../constants/acag';
import {
  ClipboardList,
  Clock,
  Cpu,
  CheckCircle2,
  MapPin,
  Search,
  RefreshCw,
} from 'lucide-react';

export const ReviewQueue = () => {
  const { isRTL } = useLanguage();
  const navigate = useNavigate();

  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [division, setDivision] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await reviewApi.getQueue({ division: division || undefined });
      const items = res?.data?.data?.results || res?.data?.results || [];
      setQueue(Array.isArray(items) ? items : []);
    } catch (e) {
      console.error('Failed to fetch review queue', e);
      setQueue([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, [division]);

  const filteredQueue = queue.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (item.case_id || '').toLowerCase().includes(q) ||
      (item.owner_name || '').toLowerCase().includes(q) ||
      (item.district || '').toLowerCase().includes(q) ||
      (item.milestone_name || '').toLowerCase().includes(q) ||
      (item.engineer_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl px-5 py-4 border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80 uppercase tracking-wider">
              HITL Quality Control
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-1">
            {isRTL ? 'ہیومن ان دی لوپ معائنہ جائزہ قطار' : 'HITL Milestone Review Queue'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRTL
              ? 'فیلڈ انجینئر کے مکمل کردہ مراحل، سائٹ تصاویر اور اے آئی تجزیے کا جائزہ لیں اور حتمی فیصلہ کریں'
              : 'Inspect submitted field milestones, review uploaded photos and advisory AI checks, and issue Accept / Override / Reject decisions'}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchQueue}
          className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 self-start lg:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isRTL ? 'ریفریش کریں' : 'Refresh Queue'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className={`h-4 w-4 text-slate-400 absolute ${isRTL ? 'right-3' : 'left-3'} top-2.5`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'مکان، مالک، مرحلہ تلاش کریں...' : 'Search case ID, owner, district, milestone...'}
            className={`w-full ${isRTL ? 'pr-9 pl-3 text-right' : 'pl-9 pr-3'} py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600`}
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <MapPin className="h-4 w-4 text-emerald-600 shrink-0" />
          <select
            value={division}
            onChange={(e) => setDivision(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
          >
            <option value="">{isRTL ? 'تمام ڈویژنز (پنجاب)' : 'All 10 Punjab Divisions'}</option>
            {PUNJAB_DIVISIONS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Queue Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs font-bold text-slate-400">
            {isRTL ? 'جائزہ قطار لوڈ ہو رہی ہے...' : 'Loading review queue from database...'}
          </div>
        ) : filteredQueue.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="h-12 w-12 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-6 w-6 text-emerald-500" />
            </div>
            <h3 className="text-sm font-black text-slate-800">
              {isRTL ? 'کوئی مرحلہ جائزے کے لیے زیر التواء نہیں' : 'No Milestones Pending Review'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isRTL
                ? 'جب فیلڈ انجینئر موبائل ایپ سے کوئی مرحلہ مکمل کرے گا تو وہ یہاں خودکار طریقے سے نظر آئے گا۔'
                : 'Completed milestones submitted by field engineers with site photos appear here in FIFO order for HITL review.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-slate-500 font-extrabold uppercase tracking-wider">
                  <th className={`py-3.5 px-5 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان آئی ڈی' : 'House ID'}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مالک / ضلع' : 'Owner & District'}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکمل مرحلہ' : 'Milestone'}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'فیلڈ انجینئر' : 'Field Engineer'}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'اے آئی تجزیہ (مشاورتی)' : 'AI Advisory'}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تاریخ جمع' : 'Submitted'}</th>
                  <th className={`py-3.5 px-5 ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائی' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredQueue.map((item, idx) => (
                  <tr
                    key={`${item.project_id}-${item.milestone_no}-${idx}`}
                    onClick={() => navigate(`/review/${item.project_id}/${item.milestone_no}`)}
                    className="hover:bg-emerald-50/40 cursor-pointer transition group"
                  >
                    <td className="py-4 px-5 font-mono font-black text-emerald-900">
                      {item.case_id}
                    </td>
                    <td className="py-4 px-4">
                      <div className="font-extrabold text-slate-900">{item.owner_name}</div>
                      <div className="text-[10px] text-slate-500">{item.district}, {item.division}</div>
                    </td>
                    <td className="py-4 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-50 text-amber-800 border border-amber-200">
                        M{item.milestone_no}: {item.milestone_name}
                      </span>
                    </td>
                    <td className="py-4 px-4 font-bold text-slate-700">
                      {item.engineer_name || 'Field Engineer'}
                    </td>
                    <td className="py-4 px-4">
                      {item.ai_proposed_grade ? (
                        <div className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                          <Cpu className="h-3 w-3" />
                          <span>{item.ai_proposed_grade}</span>
                          {item.ai_confidence !== null && item.ai_confidence !== undefined && (
                            <span className="font-mono">({Math.round(Number(item.ai_confidence))}%)</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400">
                          {isRTL ? 'اے آئی زیر التواء' : 'Pending AI Analysis'}
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-slate-500 font-mono">
                      {item.submitted_date ? new Date(item.submitted_date).toLocaleDateString() : '—'}
                    </td>
                    <td className={`py-4 px-5 ${isRTL ? 'text-left' : 'text-right'}`}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/review/${item.project_id}/${item.milestone_no}`);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-2xs transition cursor-pointer inline-flex items-center gap-1"
                      >
                        <ClipboardList className="h-3.5 w-3.5" />
                        <span>{isRTL ? 'معائنہ کریں' : 'Inspect'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
