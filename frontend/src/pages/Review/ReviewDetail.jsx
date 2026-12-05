import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { reviewApi } from '../../api/endpoints';
import { Spinner } from '../../components/common/Spinner';
import { BilingualLabel } from '../../components/common/BilingualLabel';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Edit3,
  Cpu,
  AlertTriangle,
  Camera,
  MapPin,
  FileText,
  Sparkles,
} from 'lucide-react';

const GRADE_OPTIONS = [
  { value: 'VERY_GOOD', label: 'Very Good (بہت عمدہ)' },
  { value: 'GOOD', label: 'Good (عمدہ)' },
  { value: 'SATISFACTORY', label: 'Satisfactory (تسلی بخش)' },
  { value: 'NOT_SATISFACTORY', label: 'Not Satisfactory (غیر تسلی بخش)' },
];

const extractPhotoBoxes = (aiResult) => {
  if (!aiResult) return [];
  if (Array.isArray(aiResult.bounding_boxes) && aiResult.bounding_boxes.length > 0) {
    return aiResult.bounding_boxes;
  }
  const defects = aiResult.defects_json || {};
  const boxes = [];
  const pushCoerced = (item, fallbackLabel = '') => {
    if (!item) return;
    let raw = item;
    let label = fallbackLabel;
    let conf = null;
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      label = raw.label || raw.class_name || raw.class || fallbackLabel || 'Detection';
      conf = raw.confidence !== undefined ? raw.confidence : null;
      const inner = raw.bbox || raw.bbox_normalized || raw.box;
      if (inner) raw = inner;
    }
    let x, y, w, h;
    if (Array.isArray(raw) && raw.length >= 4) {
      [x, y, w, h] = raw.map(Number);
    } else if (raw && typeof raw === 'object') {
      x = Number(raw.x);
      y = Number(raw.y);
      w = Number(raw.w !== undefined ? raw.w : raw.width);
      h = Number(raw.h !== undefined ? raw.h : raw.height);
    }
    if ([x, y, w, h].some((v) => Number.isNaN(v)) || w <= 0 || h <= 0) return;
    boxes.push({
      x: Math.max(0, Math.min(1, x)),
      y: Math.max(0, Math.min(1, y)),
      w: Math.max(0, Math.min(1, w)),
      h: Math.max(0, Math.min(1, h)),
      label,
      confidence: conf,
    });
  };
  ['detections', 'bounding_boxes', 'boxes', 'bboxes'].forEach((k) => {
    if (Array.isArray(defects[k])) defects[k].forEach((b) => pushCoerced(b));
  });
  if (Array.isArray(defects.photos)) {
    defects.photos.forEach((ph) => {
      if (ph && typeof ph === 'object') {
        ['detections', 'bounding_boxes', 'boxes', 'bboxes'].forEach((k) => {
          if (Array.isArray(ph[k])) ph[k].forEach((b) => pushCoerced(b));
        });
      }
    });
  }
  if (defects.bounding_box || defects.bbox || defects.bbox_normalized) {
    pushCoerced(defects.bounding_box || defects.bbox || defects.bbox_normalized);
  }
  return boxes;
};

export const ReviewDetail = () => {
  const { projectId, milestoneNo } = useParams();
  const navigate = useNavigate();
  const { isRTL } = useLanguage();
  const { fetchBackendData, showToast } = useDashboardData();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [decision, setDecision] = useState('ACCEPTED');
  const [grade, setGrade] = useState('GOOD');
  const [remarks, setRemarks] = useState('');
  const [rectificationText, setRectificationText] = useState('');

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await reviewApi.getDetail(projectId, milestoneNo);
        const payload = res?.data?.data || res?.data || null;
        setData(payload);
        const firstAi = payload?.photos?.[0]?.ai_result;
        if (firstAi?.proposed_grade) {
          setGrade(firstAi.proposed_grade);
        }
      } catch (e) {
        console.error('Failed to load review detail', e);
        setErrorMsg(e?.response?.data?.message || 'Unable to load milestone review details.');
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [projectId, milestoneNo]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (decision === 'REJECTED' && !rectificationText.trim()) {
      showToast(isRTL ? 'مسترد کرنے کی صورت میں اصلاحی ہدایات درج کرنا لازمی ہے۔' : 'Rectification instructions are mandatory when rejecting a milestone.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      await reviewApi.submitReview(projectId, milestoneNo, {
        decision,
        final_grade: grade,
        remarks,
        rectification_text: rectificationText,
      });
      await fetchBackendData();
      showToast(`Milestone review submitted (${decision}).`);
      navigate('/review-queue');
    } catch (e) {
      showToast(e?.response?.data?.message || 'Review submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-[8px] p-12 border border-[#CBD5E1]">
        <Spinner
          size="md"
          message={isRTL ? 'تفصیلات لوڈ ہو رہی ہیں...' : 'Loading milestone photos and review record...'}
        />
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-rose-200 text-center space-y-3">
        <p className="text-sm font-bold text-rose-700">{errorMsg || 'Review record not found'}</p>
        <button
          type="button"
          onClick={() => navigate('/review-queue')}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          Back to Queue
        </button>
      </div>
    );
  }

  const project = data.project || {};
  const milestone = data.milestone || {};
  const photos = Array.isArray(data.photos) ? data.photos : [];
  const primaryPhoto = photos[0] || null;
  const aiResult = primaryPhoto?.ai_result || null;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#064E3B] px-5 py-3.5 rounded-[8px] border border-[#047857] text-white">
        <button
          type="button"
          onClick={() => navigate('/review-queue')}
          className="flex items-center gap-1.5 text-xs font-semibold text-white hover:text-[#FBBF24] transition cursor-pointer"
        >
          <ArrowLeft className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
          <span>{isRTL ? 'واپس قطار پر جائیں' : 'Back to Queue'}</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-semibold flex-wrap">
          <span className="font-mono text-white font-bold px-2.5 py-0.5 bg-[#047857] rounded border border-white/20">
            {project.case_id}
          </span>
          <span className="text-emerald-100">
            {project.owner_name} ({project.district}, {project.division})
          </span>
          <span className="px-2.5 py-0.5 rounded text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E]">
            Milestone {milestone.milestone_no}: {milestone.name}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Real Site Photos */}
        <div className="lg:col-span-7 bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#064E3B]" />
            <span>{isRTL ? 'سائٹ کی اپ لوڈ کردہ تصاویر' : 'Submitted Inspection Photos'}</span>
            <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569] text-[10px] font-semibold border border-[#CBD5E1]">
              {photos.length} {isRTL ? 'تصاویر' : 'photo(s)'}
            </span>
          </h3>

          {photos.length === 0 ? (
            <div className="rounded-lg bg-[#F8FAFC] border border-dashed border-[#CBD5E1] h-72 flex flex-col items-center justify-center text-center p-6 space-y-2">
              <Camera className="h-8 w-8 text-[#94A3B8]" />
              <p className="text-xs font-semibold text-[#334155]">
                {isRTL ? 'اس مرحلے کے لیے ابھی کوئی تصویر اپ لوڈ نہیں ہوئی' : 'No site photos uploaded for this milestone yet'}
              </p>
              <p className="text-[11px] text-[#64748B]">
                {isRTL ? 'موبائل ایپ سے جیو ٹیگ تصویر آنے کے بعد یہاں ظاہر ہوگی' : 'Photos uploaded from the mobile app will display here with GPS telemetry.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {photos.map((ph, idx) => {
                const boxes = extractPhotoBoxes(ph.ai_result);
                const hasCoords =
                  ph.latitude !== null &&
                  ph.latitude !== undefined &&
                  ph.longitude !== null &&
                  ph.longitude !== undefined;
                const accuracyText =
                  ph.gps_accuracy_m !== null && ph.gps_accuracy_m !== undefined
                    ? Math.round(Number(ph.gps_accuracy_m))
                    : 5;
                return (
                  <div key={ph.id || idx} className="rounded-lg border border-[#CBD5E1] overflow-hidden bg-slate-900">
                    <div className="relative h-80 flex items-center justify-center p-2">
                      <div className="relative inline-block max-h-full max-w-full">
                        <img
                          src={ph.image_ref}
                          alt={`Milestone ${milestone.milestone_no || milestone.no} site photo ${idx + 1}`}
                          className="max-h-76 max-w-full object-contain block rounded"
                        />
                        {boxes.map((b, bIdx) => {
                          const lblLow = String(b.label || '').toLowerCase();
                          const isBenign = lblLow === 'helmet' || lblLow === 'worker' || lblLow === 'safety-vest' || lblLow === 'safety vest' || lblLow === 'vest';
                          const isPpeAlert = lblLow.includes('missing') || lblLow.includes('no-helmet') || lblLow.includes('no_helmet') || lblLow.includes('ppe');
                          const borderCls = isBenign
                            ? 'border-emerald-400 bg-emerald-500/10'
                            : isPpeAlert
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-rose-500 bg-rose-500/15';
                          const pillCls = isBenign
                            ? 'bg-emerald-600 text-white'
                            : isPpeAlert
                              ? 'bg-amber-600 text-white'
                              : 'bg-rose-600 text-white';
                          return (
                            <div
                              key={bIdx}
                              style={{
                                left: `${b.x * 100}%`,
                                top: `${b.y * 100}%`,
                                width: `${b.w * 100}%`,
                                height: `${b.h * 100}%`,
                              }}
                              className={`absolute border-2 pointer-events-none ${borderCls}`}
                            >
                              {b.label && (
                                <span className={`absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shadow ${pillCls}`}>
                                  {b.label}
                                  {b.confidence !== null && b.confidence !== undefined
                                    ? ` (${Math.round(Number(b.confidence) <= 1 ? Number(b.confidence) * 100 : Number(b.confidence))}%)`
                                    : ''}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-black/80 text-white text-[10px] font-mono flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 text-[#4ADE80]" />
                        <span>
                          {hasCoords
                            ? `GPS: ${Number(ph.latitude).toFixed(5)}, ${Number(ph.longitude).toFixed(5)} (±${accuracyText}m)`
                            : 'GPS: Coordinates unavailable'}
                        </span>
                      </div>
                      {boxes.length > 0 && (
                        <div className="absolute top-3 right-3 px-2 py-0.5 rounded bg-black/80 text-white text-[10px] font-semibold">
                          {boxes.length} AI Box{boxes.length > 1 ? 'es' : ''}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {milestone.remarks && (
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
              <span className="font-semibold text-[#64748B] uppercase tracking-wider text-[10px] block mb-1">
                {isRTL ? 'فیلڈ انجینئر کے ریمارکس' : 'Field Engineer Remarks'}
              </span>
              <p className="text-[#0F172A] font-medium">{milestone.remarks}</p>
            </div>
          )}
        </div>

        {/* Right: Advisory AI Info + Human Decision Form */}
        <div className="lg:col-span-5 space-y-4">
          {/* Advisory AI Box */}
          <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#1D4ED8]" />
                <span>{isRTL ? 'اے آئی مشاورتی تجزیہ' : 'AI Quality Check (Advisory Only)'}</span>
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#DBEAFE] text-[#1E40AF] border border-[#93C5FD]">
                <Sparkles className="h-3 w-3 inline mr-1" />
                Advisory
              </span>
            </div>

            {aiResult ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between p-2.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="text-[#475569] font-medium">Proposed Grade</span>
                  <span className="font-bold text-[#1E40AF]">{aiResult.proposed_grade || 'N/A'}</span>
                </div>
                <div className="flex justify-between p-2.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="text-[#475569] font-medium">Confidence Score</span>
                  <span className="font-mono font-bold text-[#0F172A]">
                    {aiResult.confidence_score !== null && aiResult.confidence_score !== undefined
                      ? `${Number(aiResult.confidence_score).toFixed(1)}%`
                      : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between p-2.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="text-[#475569] font-medium">Blur Check</span>
                  <span className={`font-bold ${aiResult.is_blurred ? 'text-[#B91C1C]' : 'text-[#15803D]'}`}>
                    {aiResult.is_blurred ? `Blurred (${aiResult.blur_score})` : 'Clear Photo'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B] font-medium">
                {isRTL
                  ? 'اے آئی ماڈل کا تجزیہ ابھی دستیاب نہیں — حتمی فیصلہ انسانی جائزہ کار خود کریں۔'
                  : 'No automated AI analysis recorded for this submission yet. Reviewer holds full decision authority.'}
              </div>
            )}
          </div>

          {/* Decision Form */}
          <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <h3 className="text-sm font-bold text-[#0F172A] mb-3 flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#064E3B]" />
              <span>{isRTL ? 'جائزہ کار کا حتمی فیصلہ' : 'Reviewer Decision'}</span>
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setDecision('ACCEPTED')}
                  className={`p-3 rounded-md border text-center font-semibold flex flex-col items-center gap-1 transition cursor-pointer ${
                    decision === 'ACCEPTED'
                      ? 'bg-[#DCFCE7] border-[#15803D] text-[#166534] ring-1 ring-[#15803D]'
                      : 'bg-white border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <CheckCircle2 className="h-5 w-5 text-[#15803D]" />
                  <span>Accept</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDecision('OVERRIDDEN')}
                  className={`p-3 rounded-md border text-center font-semibold flex flex-col items-center gap-1 transition cursor-pointer ${
                    decision === 'OVERRIDDEN'
                      ? 'bg-[#FEF3C7] border-[#B45309] text-[#92400E] ring-1 ring-[#B45309]'
                      : 'bg-white border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Edit3 className="h-5 w-5 text-[#B45309]" />
                  <span>Override</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDecision('REJECTED')}
                  className={`p-3 rounded-md border text-center font-semibold flex flex-col items-center gap-1 transition cursor-pointer ${
                    decision === 'REJECTED'
                      ? 'bg-[#FEE2E2] border-[#B91C1C] text-[#991B1B] ring-1 ring-[#B91C1C]'
                      : 'bg-white border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <XCircle className="h-5 w-5 text-[#B91C1C]" />
                  <span>Reject</span>
                </button>
              </div>

              <div>
                <BilingualLabel en="Final Quality Grade" ur="حتمی کوالٹی گریڈ" required />
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full px-3 py-2 border border-[#CBD5E1] rounded-md bg-white font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g.value} value={g.value}>{g.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <BilingualLabel en="Reviewer Remarks" ur="مشاہدات / ریمارکس" />
                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 border border-[#CBD5E1] rounded-md bg-white text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B]"
                  placeholder={isRTL ? 'تکنیکی مشاہدات درج کریں...' : 'Add technical observations or grade rationale...'}
                />
              </div>

              {decision === 'REJECTED' && (
                <div className="p-3 rounded-md bg-[#FEE2E2] border border-[#FCA5A5] space-y-1.5">
                  <BilingualLabel
                    en="Rectification Instructions"
                    ur="اصلاحی ہدایات"
                    required
                    className="!text-[#991B1B]"
                  />
                  <textarea
                    value={rectificationText}
                    onChange={(e) => setRectificationText(e.target.value)}
                    rows={3}
                    required
                    className="w-full p-2.5 border border-[#FCA5A5] rounded-md bg-white text-[#0F172A] focus:ring-2 focus:ring-[#B91C1C]"
                    placeholder={isRTL ? 'فیلڈ انجینئر کے لیے واضح اصلاحی ہدایات لکھیں...' : 'Provide clear corrective instructions for the field engineer...'}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white font-semibold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? (isRTL ? 'فیصلہ محفوظ ہو رہا ہے...' : 'Submitting Review...')
                  : (isRTL ? 'حتمی فیصلہ محفوظ کریں' : 'Submit HITL Decision to Database')}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
