import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import {
  Cpu,
  Sparkles,
  CheckCircle2,
  Check,
  X,
  Search,
  MapPin,
  Maximize2,
  ChevronDown,
  ChevronsUpDown,
  BarChart3,
  Camera
} from 'lucide-react';

const CompactAITab = ({
  id,
  isOpen,
  onToggle,
  title,
  subtitle,
  badge,
  icon: Icon,
  iconClass,
  badgeClass,
  accentClass,
  isRTL,
  children,
}) => (
  <div
    className={`rounded-xl overflow-hidden border bg-white transition-all duration-150 ${
      isOpen
        ? 'border-slate-300/90 shadow-xs'
        : 'border-slate-200/80 shadow-2xs hover:border-slate-300/80'
    }`}
  >
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-expanded={isOpen}
      className={`w-full px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 sm:gap-3 bg-white hover:bg-slate-50/70 transition-colors duration-150 cursor-pointer border-l-[3px] ${accentClass} ${
        isRTL ? 'text-right border-l-0 border-r-[3px]' : 'text-left'
      }`}
    >
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
        <span className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${iconClass}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 truncate min-w-0">
          {title}
        </h2>
        {subtitle && (
          <span className="hidden lg:inline text-xs text-slate-400 font-normal truncate">
            — {subtitle}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {badge && (
          <span className={`hidden sm:inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${badgeClass}`}>
            <span className="ltr-isolate">{badge}</span>
          </span>
        )}
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-slate-700' : ''
          }`}
        />
      </div>
    </button>

    {isOpen && (
      <div className="p-4 sm:p-5 bg-slate-50/35 border-t border-slate-100">{children}</div>
    )}
  </div>
);

export const AIHazardDetection = () => {
  const { isRTL } = useLanguage();
  const { aiHazards, aiPhotosAudited, resolveAiHazard } = useDashboardData();

  const [selectedHazard, setSelectedHazard] = useState(null);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [openSections, setOpenSections] = useState({ metrics: true, gallery: true });

  const toggleSection = (id) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const anySectionOpen = openSections.metrics || openSections.gallery;
  const toggleAllSections = () => {
    const next = !anySectionOpen;
    setOpenSections({ metrics: next, gallery: next });
  };

  const totalImagesAnalyzed = aiPhotosAudited || 0;
  const totalHazardsDetected = aiHazards.length;
  const criticalHazards = aiHazards.filter((h) => h.severity === 'Critical').length;
  const resolvedHazards = aiHazards.filter((h) => h.status === 'Resolved').length;
  const pendingHazards = aiHazards.filter((h) => h.status === 'Pending Review').length;

  const filteredHazards = aiHazards.filter((h) => {
    if (activeFilter === 'PENDING' && h.status !== 'Pending Review') return false;
    if (activeFilter === 'RESOLVED' && h.status !== 'Resolved') return false;
    if (activeFilter === 'CRITICAL' && h.severity !== 'Critical') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        String(h.id || '').toLowerCase().includes(q) ||
        String(h.houseId || '').toLowerCase().includes(q) ||
        String(h.hazardName || '').toLowerCase().includes(q) ||
        String(h.engineerAssigned || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-3.5">
      {/* Header */}
      <div className="bg-white rounded-2xl px-5 py-4 border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200/80 flex items-center gap-1 uppercase tracking-wider">
              <Sparkles className="h-3 w-3 text-purple-600" />
              <span>{isRTL ? 'اے آئی مشاورتی وژن انجن' : 'Advisory AI Vision Audit'}</span>
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-1">
            {isRTL ? 'اے آئی ویژن اور خطرات کی شناخت' : 'AI Vision & Hazard Detection'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRTL
              ? 'سائٹ کی تصاویر سے حفاظتی خلاف ورزیوں اور تعمیراتی نقائص کا ڈیٹا بیس جائزہ'
              : 'Database-backed inspection photo analysis for safety non-compliance and structural quality anomalies (advisory only)'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAllSections}
            className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ChevronsUpDown className="h-3.5 w-3.5 text-slate-500" />
            <span>
              {anySectionOpen
                ? isRTL ? 'سب چھپائیں' : 'Collapse All'
                : isRTL ? 'سب کھولیں' : 'Expand All'}
            </span>
          </button>

          <span className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap">
            <Cpu className="h-3.5 w-3.5 text-purple-600" />
            <span>{totalHazardsDetected} {isRTL ? 'ریکارڈز' : 'DB Records'}</span>
          </span>
        </div>
      </div>

      {/* Slim Dropdown 1: Real AI Metrics from DB */}
      <CompactAITab
        id="metrics"
        isOpen={!!openSections.metrics}
        onToggle={toggleSection}
        icon={BarChart3}
        accentClass="border-l-purple-500"
        iconClass="bg-purple-50 text-purple-700"
        badgeClass="bg-purple-50 text-purple-800 border border-purple-200/70"
        title={isRTL ? 'اے آئی تجزیاتی اعداد و شمار' : 'AI Vision Audit Overview'}
        subtitle={isRTL ? 'تصاویر کا جائزہ، اہم خطرات اور زیر التواء' : 'Audited photos, critical flags & review queue'}
        badge={`${totalImagesAnalyzed} ${isRTL ? 'تصاویر' : 'Audited'}`}
        isRTL={isRTL}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs hover:border-purple-200 transition flex items-center gap-3.5">
            <div className="h-12 min-w-[4rem] px-2.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200/80 flex items-center justify-center shrink-0">
              <span className="text-base font-bold leading-none ltr-isolate">{totalImagesAnalyzed}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {isRTL ? 'جانچ شدہ تصاویر' : 'Photos Audited'}
              </span>
              <span className="text-sm font-bold text-slate-900 block mt-0.5">
                {isRTL ? 'سائٹ کی تصاویر' : 'Site Captures'}
              </span>
              <span className="text-[11px] text-purple-700 font-medium block mt-0.5">
                {isRTL ? 'ڈیٹا بیس میں محفوظ' : 'Geo-tagged & Stored'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs hover:border-rose-200 transition flex items-center gap-3.5">
            <div className="h-12 min-w-[3.25rem] px-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200/80 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{criticalHazards}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {isRTL ? 'اہم خطرات' : 'Critical Detections'}
              </span>
              <span className="text-sm font-bold text-slate-900 block mt-0.5">
                {isRTL ? 'فوری توجہ' : 'Flagged Hazards'}
              </span>
              <span className="text-[11px] text-rose-600 font-medium block mt-0.5">
                {isRTL ? 'معائنہ کی نشاندہی' : 'Automated Quality Flags'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs hover:border-amber-200 transition flex items-center gap-3.5">
            <div className="h-12 min-w-[3.25rem] px-2.5 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{pendingHazards}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {isRTL ? 'زیر جائزہ سائٹس' : 'Pending Review'}
              </span>
              <span className="text-sm font-bold text-slate-900 block mt-0.5">
                {isRTL ? 'سائٹس باقی' : 'Items in Queue'}
              </span>
              <span className="text-[11px] text-amber-700 font-medium block mt-0.5">
                {isRTL ? 'انجینئر کی منظوری درکار' : 'Awaiting Officer Clearance'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs hover:border-emerald-200 transition flex items-center gap-3.5">
            <div className="h-12 min-w-[3.25rem] px-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{resolvedHazards}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {isRTL ? 'حل شدہ خطرات' : 'Resolved & Cleared'}
              </span>
              <span className="text-sm font-bold text-slate-900 block mt-0.5">
                {isRTL ? 'تصدیق شدہ کیسز' : 'Verified Cleared'}
              </span>
              <span className="text-[11px] text-emerald-700 font-medium block mt-0.5">
                {isRTL ? 'تصدیق شدہ' : 'Closed in System'}
              </span>
            </div>
          </div>
        </div>
      </CompactAITab>

      {/* Slim Dropdown 2: Filters Toolbar + Gallery */}
      <CompactAITab
        id="gallery"
        isOpen={!!openSections.gallery}
        onToggle={toggleSection}
        icon={Cpu}
        accentClass="border-l-amber-500"
        iconClass="bg-amber-50 text-amber-700"
        badgeClass="bg-slate-100 text-slate-700 border border-slate-200/80"
        title={isRTL ? 'شناخت شدہ خطرات کی گیلری' : 'Detected Hazards Visual Gallery'}
        subtitle={isRTL ? 'تلاش، فلٹر اور ثبوت کا معائنہ' : 'Search detections & inspect uploaded evidence'}
        badge={`${filteredHazards.length} ${isRTL ? 'نتائج' : 'Items'}`}
        isRTL={isRTL}
      >
        <div className="space-y-4">
          <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className={`h-4 w-4 text-slate-400 absolute ${isRTL ? 'right-3.5' : 'left-3.5'} top-2.5`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isRTL ? 'خطرہ، مکان آئی ڈی یا انجینئر تلاش کریں...' : 'Search hazard name, house ID, engineer...'}
                className={`w-full ${isRTL ? 'pr-10 pl-4 text-right' : 'pl-10 pr-4'} py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-purple-500/15 focus:border-purple-400 text-slate-800 font-medium transition`}
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              {[
                { id: 'ALL', label: isRTL ? 'تمام خطرات' : 'All Hazards' },
                { id: 'PENDING', label: isRTL ? 'زیر جائزہ' : 'Pending Review' },
                { id: 'CRITICAL', label: isRTL ? 'صرف شدید' : 'Critical Only' },
                { id: 'RESOLVED', label: isRTL ? 'حل شدہ' : 'Resolved' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer whitespace-nowrap ${
                    activeFilter === f.id
                      ? 'bg-slate-800 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredHazards.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 space-y-2">
              <Camera className="h-8 w-8 text-slate-300 mx-auto" />
              <h3 className="text-sm font-black text-slate-800">
                {isRTL ? 'ابھی تک کوئی اے آئی خطرہ ریکارڈ نہیں ہوا' : 'No AI Hazard Detections Yet'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {isRTL
                  ? 'موبائل ایپ سے سائٹ کی تصاویر اپ لوڈ ہونے کے بعد اے آئی ماڈل کی نشاندہی یہاں نظر آئے گی۔'
                  : 'Real hazard analysis results will appear here automatically once inspection photos are uploaded and processed.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
              {filteredHazards.map((hazard) => (
                <div
                  key={hazard.id}
                  className={`bg-white rounded-2xl p-4 border shadow-2xs space-y-3.5 hover:shadow-sm transition duration-150 flex flex-col justify-between ${
                    hazard.status === 'Pending Review' ? 'border-rose-200 ring-1 ring-rose-100' : 'border-slate-200/80'
                  }`}
                >
                  <div>
                    <div className="relative h-48 sm:h-56 rounded-xl overflow-hidden border border-slate-200 bg-slate-900 flex items-center justify-center">
                      {hazard.photoUrl ? (
                        <img
                          src={hazard.photoUrl}
                          alt={hazard.hazardName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-slate-400 text-xs flex flex-col items-center gap-1.5">
                          <Camera className="h-7 w-7" />
                          <span>No image uploaded</span>
                        </div>
                      )}

                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                        <span className="text-[10.5px] font-bold bg-slate-900/80 backdrop-blur-md text-white px-2.5 py-1 rounded-lg ltr-isolate">
                          {hazard.id} • {hazard.houseId}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold backdrop-blur-md ${
                            hazard.severity === 'Critical'
                              ? 'bg-rose-600/90 text-white'
                              : 'bg-amber-600/90 text-white'
                          }`}
                        >
                          {hazard.severity}
                        </span>
                      </div>

                      <div className="absolute bottom-3 left-3 right-3 bg-slate-900/80 backdrop-blur-md px-3 py-2 rounded-lg text-white flex items-center justify-between text-xs font-semibold">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                          <span>{isRTL ? 'ماڈل اعتماد:' : 'Confidence:'}</span>
                        </div>
                        <span className="text-emerald-400 font-bold ltr-isolate">{hazard.confidencePct}%</span>
                      </div>
                    </div>

                    <div className="space-y-2.5 mt-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">{hazard.hazardName}</h3>
                          <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                            <MapPin className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                            <span>{hazard.houseId}</span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                            hazard.status === 'Resolved'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {hazard.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold block">{isRTL ? 'متعلقہ افسر' : 'Assigned Officer'}</span>
                          <span className="font-bold text-slate-800 truncate block">{hazard.engineerAssigned}</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold block">{isRTL ? 'وقت' : 'Detected At'}</span>
                          <span className="font-bold text-slate-800 block ltr-isolate">{hazard.detectedAt}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedHazard(hazard)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>{isRTL ? 'تفصیل' : 'Inspect'}</span>
                    </button>

                    {hazard.status === 'Pending Review' ? (
                      <button
                        type="button"
                        onClick={() => resolveAiHazard(hazard.id)}
                        className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                        <span>{isRTL ? 'حل شدہ قرار دیں' : 'Mark Resolved'}</span>
                      </button>
                    ) : (
                      <div className="flex-1 py-2 bg-emerald-50 text-emerald-800 text-center text-xs font-bold rounded-xl border border-emerald-200 flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>{isRTL ? 'حل شدہ' : 'Cleared'}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CompactAITab>

      {selectedHazard && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex-1 pr-3">
                <h3 className="text-base font-black text-slate-900">{selectedHazard.hazardName}</h3>
                <p className="text-xs text-slate-400 font-mono">{selectedHazard.id} • {selectedHazard.houseId}</p>
              </div>
              <button
                onClick={() => setSelectedHazard(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedHazard.photoUrl ? (
              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-900">
                <img src={selectedHazard.photoUrl} alt="Hazard Evidence" className="w-full h-80 object-contain" />
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 h-48 flex items-center justify-center text-xs text-slate-400">
                No image file attached
              </div>
            )}

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">{isRTL ? 'درجہ بندی:' : 'Classification:'}</span>
                <span className="font-black text-slate-900">{selectedHazard.hazardName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isRTL ? 'اعتماد سکور:' : 'Confidence Score:'}</span>
                <span className="font-mono font-black text-emerald-700">{selectedHazard.confidencePct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isRTL ? 'فیلڈ انجینئر:' : 'Assigned Engineer:'}</span>
                <span className="font-bold text-orange-700">{selectedHazard.engineerAssigned}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedHazard(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
              >
                {isRTL ? 'بند کریں' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
