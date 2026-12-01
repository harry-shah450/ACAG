import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { reviewApi } from '../../api/endpoints';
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

export const ReviewDetail = () => {
  const { projectId, milestoneNo } = useParams();
  const navigate = useNavigate();
  const { isRTL } = useLanguage();
  const { fetchBackendData } = useDashboardData();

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
      alert(isRTL ? 'مسترد کرنے کی صورت میں اصلاحی ہدایات درج کرنا لازمی ہے۔' : 'Rectification instructions are mandatory when rejecting a milestone.');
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
      navigate('/review-queue');
    } catch (e) {
      alert(e?.response?.data?.message || 'Review submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 text-xs font-bold text-slate-400">
        {isRTL ? 'تفصیلات لوڈ ہو رہی ہیں...' : 'Loading milestone photos and review record...'}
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
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <button
          type="button"
          onClick={() => navigate('/review-queue')}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition cursor-pointer"
        >
          <ArrowLeft className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
          <span>{isRTL ? 'واپس قطار پر جائیں' : 'Back to Queue'}</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-bold flex-wrap">
          <span className="font-mono text-emerald-950 font-black px-3 py-1 bg-emerald-50 rounded-lg border border-emerald-200">
            {project.case_id}
          </span>
          <span className="text-slate-600 font-bold">
            {project.owner_name} ({project.district}, {project.division})
          </span>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-50 text-amber-800 border border-amber-200">
            Milestone {milestone.milestone_no}: {milestone.name}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Real Site Photos */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs space-y-4">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Camera className="h-4 w-4 text-emerald-600" />
            <span>{isRTL ? 'سائٹ کی اپ لوڈ کردہ تصاویر' : 'Submitted Inspection Photos'}</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
              {photos.length} {isRTL ? 'تصاویر' : 'photo(s)'}
            </span>
          </h3>

          {photos.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 h-72 flex flex-col items-center justify-center text-center p-6 space-y-2">
              <Camera className="h-8 w-8 text-slate-300" />
              <p className="text-xs font-bold text-slate-600">
                {isRTL ? 'اس مرحلے کے لیے ابھی کوئی تصویر اپ لوڈ نہیں ہوئی' : 'No site photos uploaded for this milestone yet'}
              </p>
              <p className="text-[11px] text-slate-400">
                {isRTL ? 'موبائل ایپ سے جیو ٹیگ تصویر آنے کے بعد یہاں ظاہر ہوگی' : 'Photos uploaded from the mobile app will display here with GPS telemetry.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {photos.map((ph, idx) => (
                <div key={ph.id || idx} className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-900">
                  <div className="relative h-80 flex items-center justify-center">
                    <img
                      src={ph.image_ref}
                      alt={`Milestone ${milestone.milestone_no} site photo ${idx + 1}`}
                      className="max-h-full max-w-full object-contain"
                    />
                    <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[10px] font-mono flex items-center gap-1.5">
                      <MapPin className="h-3 w-3 text-emerald-400" />
                      <span>GPS: {ph.latitude}, {ph.longitude} (±{ph.gps_accuracy_m || 5}m)</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {milestone.remarks && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
              <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] block mb-1">
                {isRTL ? 'فیلڈ انجینئر کے ریمارکس' : 'Field Engineer Remarks'}
              </span>
              <p className="text-slate-800 font-medium">{milestone.remarks}</p>
            </div>
          )}
        </div>

        {/* Right: Advisory AI Info + Human Decision Form */}
        <div className="lg:col-span-5 space-y-5">
          {/* Advisory AI Box */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Cpu className="h-4 w-4 text-indigo-600" />
                <span>{isRTL ? 'اے آئی مشاورتی تجزیہ' : 'AI Quality Check (Advisory Only)'}</span>
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                <Sparkles className="h-3 w-3 inline mr-1" />
                Advisory
              </span>
            </div>

            {aiResult ? (
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 font-semibold">Proposed Grade</span>
                  <span className="font-black text-indigo-800">{aiResult.proposed_grade || 'N/A'}</span>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 font-semibold">Confidence Score</span>
                  <span className="font-mono font-bold text-slate-900">
                    {aiResult.confidence_score !== null && aiResult.confidence_score !== undefined
                      ? `${Number(aiResult.confidence_score).toFixed(1)}%`
                      : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 font-semibold">Blur Check</span>
                  <span className={`font-bold ${aiResult.is_blurred ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {aiResult.is_blurred ? `Blurred (${aiResult.blur_score})` : 'Clear Photo'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-500 font-medium">
                {isRTL
                  ? 'اے آئی ماڈل کا تجزیہ ابھی دستیاب نہیں — حتمی فیصلہ انسانی جائزہ کار خود کریں۔'
                  : 'No automated AI analysis recorded for this submission yet. Reviewer holds full decision authority.'}
              </div>
            )}
          </div>

          {/* Decision Form */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs">
            <h3 className="text-sm font-black text-slate-900 mb-3 flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-600" />
              <span>{isRTL ? 'جائزہ کار کا حتمی فیصلہ' : 'Reviewer Decision'}</span>
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setDecision('ACCEPTED')}
                  className={`p-3 rounded-xl border text-center font-bold flex flex-col items-center gap-1 transition cursor-pointer ${
                    decision === 'ACCEPTED'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <span>Accept</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDecision('OVERRIDDEN')}
                  className={`p-3 rounded-xl border text-center font-bold flex flex-col items-center gap-1 transition cursor-pointer ${
                    decision === 'OVERRIDDEN'
                      ? 'bg-amber-50 border-amber-500 text-amber-900 ring-1 ring-amber-500'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Edit3 className="h-5 w-5 text-amber-600" />
                  <span>Override</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDecision('REJECTED')}
                  className={`p-3 rounded-xl border text-center font-bold flex flex-col items-center gap-1 transition cursor-pointer ${
                    decision === 'REJECTED'
                      ? 'bg-rose-50 border-rose-500 text-rose-900 ring-1 ring-rose-500'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <XCircle className="h-5 w-5 text-rose-600" />
                  <span>Reject</span>
                </button>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  {isRTL ? 'حتمی کوالٹی گریڈ' : 'Final Quality Grade'}
                </label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50 font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-600"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g.value} value={g.value}>{g.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  {isRTL ? 'مشاہدات / ریمارکس' : 'Reviewer Remarks'}
                </label>
                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  rows={2}
                  className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-600"
                  placeholder={isRTL ? 'تکنیکی مشاہدات درج کریں...' : 'Add technical observations or grade rationale...'}
                />
              </div>

              {decision === 'REJECTED' && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5">
                  <label className="text-[11px] font-black uppercase text-rose-800 flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>{isRTL ? 'اصلاحی ہدایات (لازمی)' : 'Rectification Instructions (Mandatory)'}</span>
                  </label>
                  <textarea
                    value={rectificationText}
                    onChange={(e) => setRectificationText(e.target.value)}
                    rows={3}
                    required
                    className="w-full p-2.5 border border-rose-300 rounded-xl bg-white text-slate-900 focus:ring-2 focus:ring-rose-500"
                    placeholder={isRTL ? 'فیلڈ انجینئر کے لیے واضح اصلاحی ہدایات لکھیں...' : 'Provide clear corrective instructions for the field engineer...'}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs shadow-md transition cursor-pointer disabled:opacity-60"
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
