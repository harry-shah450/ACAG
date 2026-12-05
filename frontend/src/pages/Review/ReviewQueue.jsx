import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { reviewApi } from '../../api/endpoints';
import { Spinner } from '../../components/common/Spinner';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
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
  const [errorMsg, setErrorMsg] = useState('');
  const [division, setDivision] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [division, searchQuery]);

  const fetchQueue = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await reviewApi.getQueue({
        division: division || undefined,
        page_size: 500,
      });
      const items = res?.data?.data?.results || res?.data?.results || [];
      setQueue(Array.isArray(items) ? items : []);
    } catch (e) {
      console.error('Failed to fetch review queue', e);
      setErrorMsg(e?.response?.data?.message || 'Unable to load review queue.');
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
    <div className="space-y-4">
      {/* Executive Header Strip */}
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0F6B3E] text-[#F0F3FF] border border-white/20 uppercase tracking-wider">
              HITL Quality Control
            </span>
          </div>
          <h1 className="text-lg font-bold text-white tracking-tight mt-1">
            {isRTL ? 'ہیومن ان دی لوپ معائنہ جائزہ قطار' : 'HITL Milestone Review Queue'}
          </h1>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {isRTL
              ? 'فیلڈ انجینئر کے مکمل کردہ مراحل، سائٹ تصاویر اور اے آئی تجزیے کا جائزہ لیں اور حتمی فیصلہ کریں'
              : 'Inspect submitted field milestones, review uploaded photos and advisory AI checks, and issue Accept / Override / Reject decisions'}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchQueue}
          className="px-3.5 py-1.5 rounded-md bg-white hover:bg-[#F0F3FF] text-[#00512C] text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shrink-0 self-start lg:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isRTL ? 'ریفریش کریں' : 'Refresh Queue'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className={`h-4 w-4 text-[#6F7A70] absolute ${isRTL ? 'right-3' : 'left-3'} top-2.5`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRTL ? 'مکان، مالک، مرحلہ تلاش کریں...' : 'Search case ID, owner, district, milestone...'}
            className={`w-full ${isRTL ? 'pr-9 pl-3 text-right' : 'pl-9 pr-3'} py-1.5 text-xs bg-white border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D]`}
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <MapPin className="h-4 w-4 text-[#00512C] shrink-0" />
          <select
            value={division}
            onChange={(e) => setDivision(e.target.value)}
            className="px-3 py-1.5 rounded-md border border-[#BFC9BE] text-xs font-semibold bg-white text-[#111C2D] focus:outline-none focus:ring-2 focus:ring-[#00512C] cursor-pointer"
          >
            <option value="">{isRTL ? 'تمام ڈویژنز (پنجاب)' : 'All 10 Punjab Divisions'}</option>
            {PUNJAB_DIVISIONS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Queue Table */}
      <div className="bg-white rounded-[8px] border border-[#BFC9BE] shadow-[0_4px_12px_rgba(0,0,0,0.05)] overflow-hidden">
        {loading ? (
          <Spinner
            size="md"
            message={isRTL ? 'جائزہ قطار لوڈ ہو رہی ہے...' : 'Loading review queue from database...'}
            className="py-12"
          />
        ) : errorMsg ? (
          <div className="p-12 text-center space-y-2">
            <h3 className="text-sm font-bold text-[#BA1A1A]">Failed to Load Review Queue</h3>
            <p className="text-xs text-[#6F7A70] max-w-md mx-auto">{errorMsg}</p>
          </div>
        ) : filteredQueue.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="h-10 w-10 rounded-md bg-[#A1F5BB] text-[#0F6B3E] flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-[#111C2D]">
              {isRTL ? 'کوئی مرحلہ جائزے کے لیے زیر التواء نہیں' : 'No Milestones Pending Review'}
            </h3>
            <p className="text-xs text-[#6F7A70] max-w-md mx-auto">
              {isRTL
                ? 'جب فیلڈ انجینئر موبائل ایپ سے کوئی مرحلہ مکمل کرے گا تو وہ یہاں خودکار طریقے سے نظر آئے گا۔'
                : 'Completed milestones submitted by field engineers with site photos appear here in FIFO order for HITL review.'}
            </p>
          </div>
        ) : (
          <>
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[820px]">
              <thead>
                <tr className="border-b border-[#E8EEFF] bg-[#00512C] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکان آئی ڈی' : 'House ID'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مالک / ضلع' : 'Owner & District'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'مکمل مرحلہ' : 'Milestone'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'فیلڈ انجینئر' : 'Field Engineer'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'اے آئی تجزیہ (مشاورتی)' : 'AI Advisory'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تاریخ جمع' : 'Submitted'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{isRTL ? 'کارروائی' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEFF]">
                {paginateItems(filteredQueue, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((item, idx) => (
                  <tr
                    key={`${item.project_id}-${item.milestone_no}-${idx}`}
                    onClick={() => navigate(`/review/${item.project_id}/${item.milestone_no}`)}
                    className="h-[44px] hover:bg-[#F0F3FF] cursor-pointer transition group align-middle"
                  >
                    <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#00512C]">
                      {item.case_id}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-[#111C2D]">{item.owner_name}</div>
                      <div className="text-[11px] text-[#6F7A70]">{item.district}, {item.division}</div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FFDCBD] text-[#895000] border border-[#FCD34D]">
                        M{item.milestone_no}: {item.milestone_name}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#3F4941]">
                      {item.engineer_name || 'Field Engineer'}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {item.ai_proposed_grade ? (
                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#535F71] bg-[#D7E3F9] px-2 py-0.5 rounded border border-[#D7E3F9]">
                          <Cpu className="h-3 w-3" />
                          <span>{item.ai_proposed_grade}</span>
                          {item.ai_confidence !== null && item.ai_confidence !== undefined && (
                            <span className="font-mono">({Math.round(Number(item.ai_confidence))}%)</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-[#6F7A70]">
                          {isRTL ? 'اے آئی زیر التواء' : 'Pending AI Analysis'}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#6F7A70] font-mono">
                      {item.submitted_date ? new Date(item.submitted_date).toLocaleDateString() : '—'}
                    </td>
                    <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/review/${item.project_id}/${item.milestone_no}`);
                        }}
                        className="px-3 py-1 rounded-md bg-[#00512C] hover:bg-[#0F6B3E] text-white font-semibold text-xs transition cursor-pointer inline-flex items-center gap-1"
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
          <TablePagination
            totalItems={filteredQueue.length}
            currentPage={paginateItems(filteredQueue, currentPage, DEFAULT_PAGE_SIZE).currentPage}
            onPageChange={setCurrentPage}
            isRTL={isRTL}
            itemLabel="reviews"
          />
          </>
        )}
      </div>
    </div>
  );
};
