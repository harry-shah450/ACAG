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
  iconBoxClass,
  badgeClass,
  isRTL,
  children,
}) => (
  <div
    className={`rounded-[8px] overflow-hidden border bg-white shadow-[0_4px_12px_rgba(0,0,0,0.05)] transition-all duration-150 ${
      isOpen
        ? 'border-[#00512C] shadow-sm'
        : 'border-[#BFC9BE] hover:border-[#00512C]'
    }`}
  >
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-expanded={isOpen}
      className={`w-full px-3.5 py-2 min-h-[48px] flex items-center justify-between gap-2.5 bg-white hover:bg-[#F0F3FF]/40 transition-colors duration-150 cursor-pointer ${
        isRTL ? 'text-right' : 'text-left'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 text-white ${iconBoxClass}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-semibold tracking-tight text-[#111C2D] leading-snug">
            {title}
          </div>
          {subtitle && (
            <div className="text-[11.5px] text-[#6F7A70] font-normal leading-snug">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {badge && (
          <span className={`hidden sm:inline-block px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${badgeClass}`}>
            <span className="ltr-isolate">{badge}</span>
          </span>
        )}
        <ChevronDown
          className={`h-4 w-4 text-[#6F7A70] transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#00512C]' : ''
          }`}
        />
      </div>
    </button>

    {isOpen && (
      <div className="p-4 bg-[#F0F3FF] border-t border-[#E8EEFF]">{children}</div>
    )}
  </div>
);

const AI_HAZARD_LABELS = [
  'Crack',
  'Spallation',
  'Missing safety helmet / PPE (Advisory)',
  'Stage Mismatch Flag',
  'Blurry Site Photo',
  'Dark / Covered Lens Photo',
  'Duplicate Photo Alert',
  'Non-Construction Photo',
];

const parseNormalizedBoxes = (hazard) => {
  if (!hazard) return [];
  const rawList = [];
  if (Array.isArray(hazard.boundingBoxes) && hazard.boundingBoxes.length > 0) {
    rawList.push(...hazard.boundingBoxes);
  } else if (hazard.boundingBox) {
    rawList.push(hazard.boundingBox);
  }

  return rawList
    .map((item) => {
      let coords = item;
      let label = hazard.hazardName || '';
      let confidence = hazard.confidencePct;

      if (typeof coords === 'string') {
        try {
          coords = JSON.parse(coords);
        } catch {
          coords = coords.split(',').map((s) => Number(s.trim()));
        }
      }

      if (Array.isArray(coords) && coords.length >= 4) {
        const [x, y, w, h] = coords.map(Number);
        if ([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0) {
          return { x, y, w, h, label, confidence };
        }
      } else if (coords && typeof coords === 'object') {
        const x = Number(coords.x);
        const y = Number(coords.y);
        const w = Number(coords.w !== undefined ? coords.w : coords.width);
        const h = Number(coords.h !== undefined ? coords.h : coords.height);
        if ([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0) {
          return {
            x,
            y,
            w,
            h,
            label: coords.label || label,
            confidence: coords.confidence !== undefined && coords.confidence !== null ? coords.confidence : confidence,
          };
        }
      }
      return null;
    })
    .filter(Boolean);
};

export const AIHazardDetection = () => {
  const { isRTL } = useLanguage();
  const { aiHazards, aiPhotosAudited, resolveAiHazard } = useDashboardData();

  const [selectedHazard, setSelectedHazard] = useState(null);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [labelFilter, setLabelFilter] = useState('ALL');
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
    if (labelFilter !== 'ALL' && !String(h.hazardName || '').toLowerCase().includes(labelFilter.toLowerCase())) {
      return false;
    }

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
      {/* Executive Header Strip */}
      <div className="bg-gradient-to-br from-[#00512C] to-[#0F6B3E] rounded-[12px] px-5 py-4 border border-[#0F6B3E] shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0F6B3E] text-[#F0F3FF] border border-white/20 flex items-center gap-1 uppercase tracking-wider">
              <Sparkles className="h-3 w-3 text-[#F59E0B]" />
              <span>{isRTL ? 'اے آئی مشاورتی وژن انجن' : 'Advisory AI Vision Audit'}</span>
            </span>
          </div>
          <h1 className="text-lg font-bold text-white tracking-tight mt-1">
            {isRTL ? 'اے آئی ویژن اور خطرات کی شناخت' : 'AI Vision & Hazard Detection'}
          </h1>
          <p className="text-xs text-[#95E9B0] mt-0.5">
            {isRTL
              ? 'سائٹ کی تصاویر سے حفاظتی خلاف ورزیوں اور تعمیراتی نقائص کا ڈیٹا بیس جائزہ'
              : 'Database-backed inspection photo analysis for safety non-compliance and structural quality anomalies (advisory only)'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAllSections}
            className="px-3 py-1.5 rounded-md bg-[#0F6B3E] hover:bg-[#0F6B3E]/80 text-white border border-white/20 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ChevronsUpDown className="h-3.5 w-3.5 text-[#95E9B0]" />
            <span>
              {anySectionOpen
                ? isRTL ? 'سب چھپائیں' : 'Collapse All'
                : isRTL ? 'سب کھولیں' : 'Expand All'}
            </span>
          </button>

          <span className="px-3 py-1.5 rounded-md bg-white text-[#00512C] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap">
            <Cpu className="h-3.5 w-3.5 text-[#00512C]" />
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
        iconBoxClass="bg-[#2563EB]"
        badgeClass="bg-[#D7E3F9] text-[#535F71] border border-[#D7E3F9]"
        title={isRTL ? 'اے آئی تجزیاتی اعداد و شمار' : 'AI Vision Audit Overview'}
        subtitle={isRTL ? 'تصاویر کا جائزہ، اہم خطرات اور زیر التواء' : 'Audited photos, critical flags & review queue'}
        badge={`${totalImagesAnalyzed} ${isRTL ? 'تصاویر' : 'Audited'}`}
        isRTL={isRTL}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
          <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] hover:border-[#2563EB] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3.5rem] px-2.5 rounded-md bg-[#D7E3F9] text-[#535F71] border border-[#D7E3F9] flex items-center justify-center shrink-0">
              <span className="text-base font-bold leading-none ltr-isolate">{totalImagesAnalyzed}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
                {isRTL ? 'جانچ شدہ تصاویر' : 'Photos Audited'}
              </span>
              <span className="text-sm font-bold text-[#111C2D] block mt-0.5">
                {isRTL ? 'سائٹ کی تصاویر' : 'Site Captures'}
              </span>
              <span className="text-[11px] text-[#2563EB] font-medium block mt-0.5">
                {isRTL ? 'ڈیٹا بیس میں محفوظ' : 'Geo-tagged & Stored'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] hover:border-[#BA1A1A] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/35 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{criticalHazards}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
                {isRTL ? 'اہم خطرات' : 'Critical Detections'}
              </span>
              <span className="text-sm font-bold text-[#111C2D] block mt-0.5">
                {isRTL ? 'فوری توجہ' : 'Flagged Hazards'}
              </span>
              <span className="text-[11px] text-[#BA1A1A] font-medium block mt-0.5">
                {isRTL ? 'معائنہ کی نشاندہی' : 'Automated Quality Flags'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] hover:border-[#895000] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#FFDCBD] text-[#895000] border border-[#FCD34D] flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{pendingHazards}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
                {isRTL ? 'زیر جائزہ سائٹس' : 'Pending Review'}
              </span>
              <span className="text-sm font-bold text-[#111C2D] block mt-0.5">
                {isRTL ? 'سائٹس باقی' : 'Items in Queue'}
              </span>
              <span className="text-[11px] text-[#895000] font-medium block mt-0.5">
                {isRTL ? 'انجینئر کی منظوری درکار' : 'Awaiting Officer Clearance'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-[8px] p-3.5 border border-[#BFC9BE] hover:border-[#0F6B3E] transition flex items-center gap-3.5">
            <div className="h-11 min-w-[3rem] px-2.5 rounded-md bg-[#A1F5BB] text-[#00512C] border border-[#95E9B0] flex items-center justify-center shrink-0">
              <span className="text-lg font-bold leading-none ltr-isolate">{resolvedHazards}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10.5px] font-semibold text-[#6F7A70] uppercase tracking-wider block">
                {isRTL ? 'حل شدہ خطرات' : 'Resolved & Cleared'}
              </span>
              <span className="text-sm font-bold text-[#111C2D] block mt-0.5">
                {isRTL ? 'تصدیق شدہ کیسز' : 'Verified Cleared'}
              </span>
              <span className="text-[11px] text-[#0F6B3E] font-medium block mt-0.5">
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
        iconBoxClass="bg-[#00512C]"
        badgeClass="bg-[#F0F3FF] text-[#00512C] border border-[#95E9B0]"
        title={isRTL ? 'شناخت شدہ خطرات کی گیلری' : 'Detected Hazards Visual Gallery'}
        subtitle={isRTL ? 'تلاش، فلٹر اور ثبوت کا معائنہ' : 'Search detections & inspect uploaded evidence'}
        badge={`${filteredHazards.length} ${isRTL ? 'نتائج' : 'Items'}`}
        isRTL={isRTL}
      >
        <div className="space-y-4">
          <div className="bg-white p-3 rounded-[8px] border border-[#BFC9BE] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
              <div className="relative w-full sm:w-72">
                <Search className={`h-4 w-4 text-[#6F7A70] absolute ${isRTL ? 'right-3' : 'left-3'} top-2`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isRTL ? 'خطرہ، مکان آئی ڈی یا انجینئر تلاش کریں...' : 'Search hazard name, house ID, engineer...'}
                  className={`w-full ${isRTL ? 'pr-9 pl-4 text-right' : 'pl-9 pr-4'} py-1.5 text-xs bg-white border border-[#BFC9BE] rounded-md focus:ring-2 focus:ring-[#00512C] focus:border-[#00512C] text-[#111C2D] transition`}
                />
              </div>

              <select
                value={labelFilter}
                onChange={(e) => setLabelFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-[#BFC9BE] rounded-md font-semibold text-[#111C2D] focus:ring-2 focus:ring-[#00512C]"
              >
                <option value="ALL">{isRTL ? 'تمام AI لیبلز' : 'All AI Labels'}</option>
                {AI_HAZARD_LABELS.map((lbl) => (
                  <option key={lbl} value={lbl}>
                    {lbl}
                  </option>
                ))}
              </select>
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
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer whitespace-nowrap ${
                    activeFilter === f.id
                      ? 'bg-[#00512C] text-white'
                      : 'bg-[#F0F3FF] border border-[#BFC9BE] text-[#3F4941] hover:bg-[#FBF9F8]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredHazards.length === 0 ? (
            <div className="bg-white rounded-[8px] p-12 text-center border border-[#BFC9BE] space-y-2">
              <Camera className="h-8 w-8 text-[#6F7A70] mx-auto" />
              <h3 className="text-sm font-bold text-[#111C2D]">
                {isRTL ? 'ابھی تک کوئی اے آئی خطرہ ریکارڈ نہیں ہوا' : 'No AI Hazard Detections Yet'}
              </h3>
              <p className="text-xs text-[#6F7A70] max-w-md mx-auto">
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
                  className={`bg-white rounded-[8px] p-4 border shadow-[0_4px_12px_rgba(0,0,0,0.05)] space-y-3 hover:border-[#00512C] transition duration-150 flex flex-col justify-between ${
                    hazard.status === 'Pending Review' ? 'border-[#BA1A1A]/35' : 'border-[#BFC9BE]'
                  }`}
                >
                  <div>
                    <div className="relative h-48 sm:h-52 rounded-md overflow-hidden border border-[#BFC9BE] bg-slate-900 flex items-center justify-center">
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

                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                        <span className="text-[10.5px] font-bold bg-[#111C2D]/90 text-white px-2 py-0.5 rounded ltr-isolate">
                          {hazard.id} • {hazard.houseId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            hazard.severity === 'Critical'
                              ? 'bg-[#BA1A1A] text-white'
                              : hazard.severity === 'High'
                              ? 'bg-[#895000] text-white'
                              : 'bg-[#2563EB] text-white'
                          }`}
                        >
                          {hazard.severity}
                        </span>
                      </div>

                      <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-[#111C2D]/90 px-3 py-1.5 rounded text-white flex items-center justify-between text-xs font-semibold">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" />
                          <span>{isRTL ? 'ماڈل اعتماد:' : 'Confidence:'}</span>
                        </div>
                        <span className="text-[#95E9B0] font-bold ltr-isolate">{hazard.confidencePct}%</span>
                      </div>
                    </div>

                    <div className="space-y-2 mt-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#111C2D]">{hazard.hazardName}</h3>
                          <div className="flex items-center gap-1 text-[11px] text-[#3F4941] mt-0.5">
                            <MapPin className="h-3.5 w-3.5 text-[#BA1A1A] shrink-0" />
                            <span>{hazard.houseId}</span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${
                            hazard.status === 'Resolved'
                              ? 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]'
                              : 'bg-[#FFDAD6] text-[#BA1A1A] border-[#BA1A1A]/35'
                          }`}
                        >
                          {hazard.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                        <div className="p-2 rounded-md bg-[#F0F3FF] border border-[#E8EEFF]">
                          <span className="text-[10px] text-[#6F7A70] font-semibold block">{isRTL ? 'متعلقہ افسر' : 'Assigned Officer'}</span>
                          <span className="font-semibold text-[#111C2D] truncate block">{hazard.engineerAssigned}</span>
                        </div>
                        <div className="p-2 rounded-md bg-[#F0F3FF] border border-[#E8EEFF]">
                          <span className="text-[10px] text-[#6F7A70] font-semibold block">{isRTL ? 'وقت' : 'Detected At'}</span>
                          <span className="font-semibold text-[#111C2D] block ltr-isolate">{hazard.detectedAt}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#E8EEFF]">
                    <button
                      type="button"
                      onClick={() => setSelectedHazard(hazard)}
                      className="px-3.5 py-1.5 bg-white border border-[#BFC9BE] hover:border-[#00512C] text-[#111C2D] text-xs font-semibold rounded-md transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>{isRTL ? 'تفصیل' : 'Inspect'}</span>
                    </button>

                    {hazard.status === 'Pending Review' ? (
                      <button
                        type="button"
                        onClick={() => resolveAiHazard(hazard.id)}
                        className="flex-1 py-1.5 bg-[#00512C] hover:bg-[#0F6B3E] text-white text-xs font-semibold rounded-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{isRTL ? 'حل شدہ قرار دیں' : 'Mark Resolved'}</span>
                      </button>
                    ) : (
                      <div className="flex-1 py-1.5 bg-[#A1F5BB] text-[#00512C] text-center text-xs font-semibold rounded-md border border-[#95E9B0] flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#0F6B3E]" />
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

      {selectedHazard && (() => {
        const normalizedBoxes = parseNormalizedBoxes(selectedHazard);
        return (
          <div className="fixed inset-0 z-[100] !mt-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#BFC9BE] shadow-xl">
              <div className="flex items-center justify-between px-5 py-3.5 bg-[#00512C] text-white border-b border-[#0F6B3E] shrink-0">
                <div className="flex-1 pr-3">
                  <h3 className="text-sm font-bold text-white">{selectedHazard.hazardName}</h3>
                  <p className="text-[11px] text-[#95E9B0] font-mono">
                    {selectedHazard.id} • {selectedHazard.houseId} • {selectedHazard.severity} • {selectedHazard.status}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedHazard(null)}
                  className="p-1 rounded-md text-[#95E9B0] hover:bg-[#0F6B3E] hover:text-white transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
              {selectedHazard.photoUrl ? (
                <div className="rounded-lg border border-[#BFC9BE] bg-slate-950 p-2 flex items-center justify-center overflow-hidden">
                  <div className="relative inline-block max-w-full">
                    <img
                      src={selectedHazard.photoUrl}
                      alt="Hazard Evidence"
                      className="block max-h-[55vh] w-auto max-w-full rounded"
                    />
                    {normalizedBoxes.map((box, idx) => {
                      const leftPct = Math.max(0, Math.min(1, box.x)) * 100;
                      const topPct = Math.max(0, Math.min(1, box.y)) * 100;
                      const widthPct = Math.max(0, Math.min(1 - box.x, box.w)) * 100;
                      const heightPct = Math.max(0, Math.min(1 - box.y, box.h)) * 100;
                      const boxColor =
                        selectedHazard.severity === 'Critical'
                          ? 'border-[#BA1A1A] bg-red-500/15'
                          : selectedHazard.severity === 'High'
                          ? 'border-[#895000] bg-amber-400/15'
                          : 'border-[#2563EB] bg-blue-400/15';
                      const labelBg =
                        selectedHazard.severity === 'Critical'
                          ? 'bg-[#BA1A1A]'
                          : selectedHazard.severity === 'High'
                          ? 'bg-[#895000]'
                          : 'bg-[#2563EB]';
                      return (
                        <div
                          key={idx}
                          style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            width: `${widthPct}%`,
                            height: `${heightPct}%`,
                          }}
                          className={`absolute border-2 ${boxColor} pointer-events-none rounded-sm`}
                        >
                          <span className={`absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[10px] font-bold text-white whitespace-nowrap shadow ${labelBg}`}>
                            {box.label || selectedHazard.hazardName}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-[#BFC9BE] bg-[#F0F3FF] h-48 flex items-center justify-center text-xs text-[#6F7A70]">
                  No image file attached
                </div>
              )}

              <div className="p-4 bg-[#F0F3FF] rounded-lg border border-[#BFC9BE] space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6F7A70]">{isRTL ? 'درجہ بندی:' : 'Classification:'}</span>
                  <span className="font-bold text-[#111C2D] text-right">{selectedHazard.hazardName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6F7A70]">{isRTL ? 'شدت / حیثیت:' : 'Severity / Status:'}</span>
                  <span className="font-semibold text-[#111C2D]">{selectedHazard.severity} • {selectedHazard.status}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6F7A70]">{isRTL ? 'اعتماد سکور:' : 'Confidence Score:'}</span>
                  <span className="font-mono font-bold text-[#0F6B3E]">{selectedHazard.confidencePct}%</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6F7A70]">{isRTL ? 'فیلڈ انجینئر:' : 'Assigned Engineer:'}</span>
                  <span className="font-semibold text-[#00512C]">{selectedHazard.engineerAssigned}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6F7A70]">Bounding Boxes [x, y, w, h]:</span>
                  <span className="font-mono text-[11px] font-semibold text-[#111C2D] ltr-isolate">
                    {normalizedBoxes.length > 0
                      ? normalizedBoxes.map((b) => `[${b.x}, ${b.y}, ${b.w}, ${b.h}]`).join(' • ')
                      : 'None recorded'}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E8EEFF]">
                <button
                  type="button"
                  onClick={() => setSelectedHazard(null)}
                  className="px-4 py-1.5 rounded-md bg-[#00512C] text-white text-xs font-semibold hover:bg-[#0F6B3E] transition cursor-pointer"
                >
                  {isRTL ? 'بند کریں' : 'Close'}
                </button>
              </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
