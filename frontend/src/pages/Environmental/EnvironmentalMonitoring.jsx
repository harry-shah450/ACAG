import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
  Building2,
  ShieldCheck,
  FileText,
  Check,
  Info,
  CheckSquare,
  Send,
  Bell,
  X
} from 'lucide-react';

// The 23 Official ACAG Environmental & Social Safeguards (ESS / HSE) Checkpoints
export const ESS_CHECKLIST_ITEMS = [
  { id: 1, text: 'Site team wears mandatory PPEs (Helmet, Shoes, gloves, reflective jackets)', category: 'Site Safety & PPE', correctiveAction: 'Immediately issue mandatory helmets, safety boots and gloves on site.' },
  { id: 2, text: 'Dust masks/respirators are used during dusty activities.', category: 'Health & Hygiene', correctiveAction: 'Provide dust masks during cement mixing and dry cutting.' },
  { id: 3, text: 'Loose, flowing or unsafe clothing is avoided during active construction tasks.', category: 'Site Safety & PPE', correctiveAction: 'Ensure fitted protective attire is worn around tools and equipment.' },
  { id: 4, text: 'Protective clothing and sturdy footwear are worn throughout active construction hours.', category: 'Site Safety & PPE', correctiveAction: 'Enforce sturdy footwear and protective apparel compliance.' },
  { id: 5, text: 'Warning signs and safety barriers are provided around construction area.', category: 'Site Safety', correctiveAction: 'Install perimeter caution tape and visible safety warning signs.' },
  { id: 6, text: 'Excavations are protected and clearly marked.', category: 'Site Safety', correctiveAction: 'Barricade open trenches with sturdy planks and reflective markers.' },
  { id: 7, text: 'Scaffolding and ladders are stable and safely secured.', category: 'Working at Heights', correctiveAction: 'Restructure scaffolding base on solid ground and tie top ladders securely.' },
  { id: 8, text: 'Temporary electrical wiring is safe with no exposure.', category: 'Electrical Safety', correctiveAction: 'Isolate exposed electric cables and install ground-fault circuit protection.' },
  { id: 9, text: 'Construction materials are safely stacked and stored.', category: 'Material Management', correctiveAction: 'Stack bricks and cement bags neatly away from walkway corridors.' },
  { id: 10, text: 'Work area is clean and free from debris, nails and trip hazards.', category: 'Housekeeping', correctiveAction: 'Perform daily end-of-day site cleanup and remove protruding nails.' },
  { id: 11, text: 'Water arrangement is available to deal with fire hazard.', category: 'Emergency Preparedness', correctiveAction: 'Station dedicated water drums and sand buckets for emergency fire response.' },
  { id: 12, text: 'Accidents, incidents or near misses have been recorded.', category: 'HSE Governance', correctiveAction: 'Maintain on-site daily incident and near-miss log.' },
  { id: 13, text: 'Construction activities are undertaken only during approved working hours.', category: 'Community Welfare', correctiveAction: 'Restrict heavy concrete pouring and noisy operations to daytime hours.' },
  { id: 14, text: 'Clean, adequate drinking water is available on site.', category: 'Site Welfare', correctiveAction: 'Provide clean, covered drinking water cooler and hydration breaks.' },
  { id: 15, text: 'A shaded/rest area is available during work breaks.', category: 'Site Welfare', correctiveAction: 'Set up temporary canvas shaded resting space on site.' },
  { id: 16, text: 'Strictly zero underage employment on the construction site.', category: 'Social Safeguards', correctiveAction: 'Zero tolerance: Immediately remove any underage person from active work areas.' },
  { id: 17, text: 'Respectful workplace conduct enforced without discrimination or harassment.', category: 'Social Safeguards', correctiveAction: 'Enforce strict dignity and non-discrimination code of conduct.' },
  { id: 18, text: 'Home construction site is clean and well organized.', category: 'Housekeeping', correctiveAction: 'Organize toolboxes and clear walkway perimeter.' },
  { id: 19, text: 'Construction waste is segregated and disposed of properly.', category: 'Waste Management', correctiveAction: 'Designate waste disposal corner and segregate recyclable debris.' },
  { id: 20, text: 'Dust is controlled through water sprinkling or other suitable measures.', category: 'Environmental Protection', correctiveAction: 'Sprinkle water twice daily on dry soil and fine sand mounds.' },
  { id: 21, text: 'Cement, fuel and chemicals are safely stored to prevent spills.', category: 'Chemical & Material Safety', correctiveAction: 'Store cement on elevated wooden pallets under waterproof cover.' },
  { id: 22, text: 'Construction activities do not create undue nuisance to nearby residents.', category: 'Community Safeguards', correctiveAction: 'Ensure road access is not blocked by gravel or sand deliveries.' },
  { id: 23, text: 'Any damage to neighbouring property has been documented and addressed.', category: 'Community Safeguards', correctiveAction: 'Inspect adjoining boundary walls and repair any accidental cracks.' },
];

const STAGE_OPTIONS = [
  'Site Preparation',
  'Foundation',
  'Plinth',
  'Roofing',
  'Finishing',
];

export const EnvironmentalMonitoring = () => {
  const { isRTL } = useLanguage();
  const { houses, engineers, essInspections, saveESSInspection } = useDashboardData();

  const [activeTab, setActiveTab] = useState('INSPECT');
  const [selectedHouseId, setSelectedHouseId] = useState('');
  const [contractorMason, setContractorMason] = useState('');
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedEngineer, setSelectedEngineer] = useState('');
  const [selectedStage, setSelectedStage] = useState('Site Preparation');
  const [generalRemarks, setGeneralRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [dispatchedNoticeModal, setDispatchedNoticeModal] = useState(null);

  // Answers start COMPLETELY UNSELECTED ({}) — never pre-filled to 100%
  const [answers, setAnswers] = useState({});
  const [itemRemarks, setItemRemarks] = useState({});

  const showNotice = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const filledHouseLookup = useMemo(() => {
    const byId = new Map();
    (essInspections || []).forEach((rec) => {
      if (rec.houseId) byId.set(rec.houseId, rec);
      if (rec.projectId) byId.set(`pk:${rec.projectId}`, rec);
    });
    return byId;
  }, [essInspections]);

  const getExistingInspection = (house) => {
    if (!house) return null;
    return filledHouseLookup.get(house.id) || filledHouseLookup.get(`pk:${house.dbId}`) || null;
  };

  useEffect(() => {
    if (!selectedHouseId && houses.length > 0) {
      const firstUnfilled = houses.find((h) => !getExistingInspection(h));
      setSelectedHouseId((firstUnfilled || houses[0]).id);
    }
  }, [houses, selectedHouseId, filledHouseLookup]);

  const selectedHouse = useMemo(() => {
    return houses.find((h) => h.id === selectedHouseId) || houses[0] || null;
  }, [houses, selectedHouseId]);

  const existingInspectionForSelected = useMemo(
    () => getExistingInspection(selectedHouse),
    [selectedHouse, filledHouseLookup]
  );

  useEffect(() => {
    if (selectedHouse) {
      if (selectedHouse.engineerName) {
        setSelectedEngineer(selectedHouse.engineerName);
      } else if (engineers.length > 0) {
        setSelectedEngineer(engineers[0].name);
      }
    }
  }, [selectedHouse, engineers]);

  const handleAnswerChange = (itemId, val) => {
    setAnswers((prev) => ({ ...prev, [itemId]: val }));
  };

  const handleMarkAll = (val) => {
    const updated = {};
    ESS_CHECKLIST_ITEMS.forEach((item) => {
      updated[item.id] = val;
    });
    setAnswers(updated);
    showNotice(`All 23 checkpoints marked as ${val}.`);
  };

  const handleClearAnswers = () => {
    setAnswers({});
    showNotice('Checklist answers cleared.');
  };

  const { metrics, rejectedItemsList, passedItemsList } = useMemo(() => {
    let yes = 0;
    let no = 0;
    let na = 0;
    let answered = 0;
    const rejected = [];
    const passed = [];

    ESS_CHECKLIST_ITEMS.forEach((item) => {
      const ans = answers[item.id];
      if (ans) answered++;
      if (ans === 'YES') {
        yes++;
        passed.push(item);
      } else if (ans === 'NO') {
        no++;
        rejected.push(item);
      } else if (ans === 'NA') {
        na++;
      }
    });

    const applicable = yes + no;
    const score = applicable > 0 ? Math.round((yes / applicable) * 100) : 0;
    return {
      metrics: { yes, no, na, answered, applicable, score },
      rejectedItemsList: rejected,
      passedItemsList: passed,
    };
  }, [answers]);

  const handleSubmitAndSendToOwner = async (e) => {
    e.preventDefault();
    if (!selectedHouse) {
      alert(isRTL ? 'براہ کرم پہلے مکان منتخب کریں۔' : 'Please register or select a house first.');
      return;
    }
    if (existingInspectionForSelected) {
      alert(
        isRTL
          ? `اس مکان (${selectedHouse.id}) کی ای ایس ایس چیک لسٹ پہلے ہی مکمل کی جا چکی ہے۔`
          : `ESS checklist has already been filled for ${selectedHouse.id}. Duplicate submission is not allowed.`
      );
      return;
    }
    if (metrics.answered === 0) {
      alert(isRTL ? 'براہ کرم کم از کم ایک معائنہ نکتہ منتخب کریں۔' : 'Please answer at least one checklist checkpoint before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await saveESSInspection({
        houseId: selectedHouse.id,
        contractorMason: contractorMason || 'Site Mason Team',
        engineerName: selectedEngineer || selectedHouse.engineerName || 'Field Engineer',
        stage: selectedStage,
        inspectionDate,
        answers,
        itemRemarks,
        rejectedItems: rejectedItemsList.map((i) => ({
          id: i.id,
          text: i.text,
          correctiveAction: i.correctiveAction,
        })),
        generalRemarks,
      });

      const isPassed = rejectedItemsList.length === 0;
      setDispatchedNoticeModal({
        ...(saved || {}),
        id: saved?.id || 'SAVED',
        caseId: selectedHouse.id,
        ownerName: selectedHouse.ownerName,
        ownerPhone: selectedHouse.ownerPhone || '',
        score: metrics.score,
        isPassed,
        rejectedItems: rejectedItemsList,
      });
      setAnswers({});
      setGeneralRemarks('');
      showNotice(
        isPassed
          ? `ESS inspection saved (${metrics.score}% compliance).`
          : `ESS inspection saved with ${rejectedItemsList.length} defect alert(s).`
      );
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to save ESS inspection');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportPDF = (recordOverride = null) => {
    const targetHouse = selectedHouse || houses[0];
    if (!targetHouse && !recordOverride) return;

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFillColor(30, 58, 138);
    doc.rect(14, 10, 182, 18, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('APNI CHHAT APNA GHAR (ACAG) PROGRAM', 105, 17, { align: 'center' });
    doc.setFontSize(9);
    doc.text('Environmental & Social Safeguards (ESS / HSE) 23-Point Site Checklist', 105, 23, { align: 'center' });

    const recAnswers = recordOverride?.answers || answers;
    const recYes = recordOverride ? recordOverride.yesCount : metrics.yes;
    const recNo = recordOverride ? recordOverride.noCount : metrics.no;
    const recNa = recordOverride ? recordOverride.naCount : metrics.na;
    const recScore = recordOverride ? recordOverride.score : metrics.score;

    const metaRows = [
      ['Case / House ID:', recordOverride?.houseId || targetHouse.id, 'Date:', recordOverride?.inspectionDate || inspectionDate],
      ['Beneficiary:', recordOverride?.ownerName || targetHouse.ownerName, 'District:', recordOverride?.district || targetHouse.district],
      ['Field Engineer:', recordOverride?.engineerName || selectedEngineer, 'Stage:', recordOverride?.stage || selectedStage],
      ['Mason / Team:', recordOverride?.contractorMason || contractorMason || '—', 'Compliance Score:', `${recScore}%`],
    ];

    autoTable(doc, {
      startY: 32,
      body: metaRows,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, textColor: [15, 23, 42] },
    });

    const checklistData = ESS_CHECKLIST_ITEMS.map((item) => {
      const ans = recAnswers[item.id] || recAnswers[String(item.id)] || '—';
      return [
        String(item.id),
        item.text,
        ans === 'YES' ? '[ X ]' : '[   ]',
        ans === 'NO' ? '[ X ]' : '[   ]',
        ans === 'NA' ? '[ X ]' : '[   ]',
      ];
    });

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 4,
      head: [['Sr.', 'Inspection Item Description', 'Yes', 'No', 'N/A']],
      body: checklistData,
      theme: 'grid',
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
      styles: { fontSize: 7.5, cellPadding: 1.6, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 132 },
        2: { cellWidth: 13, halign: 'center' },
        3: { cellWidth: 13, halign: 'center' },
        4: { cellWidth: 14, halign: 'center' },
      },
    });

    const finalY = doc.lastAutoTable.finalY + 6;
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text(`Summary: Yes: ${recYes} | No: ${recNo} | N/A: ${recNa} | Score: ${recScore}%`, 14, finalY);
    doc.save(`ACAG_ESS_Checklist_${recordOverride?.houseId || targetHouse?.id || 'Site'}.pdf`);
  };

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg('')}><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-500/30 text-blue-200 border border-blue-400/30 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-300" />
                APNI CHHAT APNA GHAR (ACAG)
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
              {isRTL ? 'ماحولیاتی و سماجی تحفظ (ESS / HSE) 23 نکاتی چیک لسٹ' : 'Environmental & Social Safeguards (ESS) Checklist'}
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              {isRTL
                ? 'سرکاری 23 نکاتی حفاظتی و ماحولیاتی معائنہ فارم — تمام جوابات ڈیٹا بیس میں محفوظ ہوتے ہیں'
                : 'Official 23-point field compliance checklist persisted directly to Django database with defect tracking'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleExportPDF(null)}
              disabled={!selectedHouse}
              className="px-4 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-black hover:bg-slate-100 flex items-center gap-2 shadow-lg transition cursor-pointer disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-blue-600" />
              <span>{isRTL ? 'پی ڈی ایف ڈاؤن لوڈ' : 'Export Checklist PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleSubmitAndSendToOwner}
              disabled={submitting || !selectedHouse}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-black flex items-center gap-2 shadow-lg transition cursor-pointer disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Saving...' : (isRTL ? 'چیک لسٹ محفوظ کریں' : 'Submit Inspection')}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('INSPECT')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'INSPECT' ? 'bg-white text-blue-900 shadow-md' : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>{isRTL ? 'معائنہ فارم' : 'Active Checklist Form'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'HISTORY' ? 'bg-white text-blue-900 shadow-md' : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>{isRTL ? `معائنہ ریکارڈز (${essInspections.length})` : `Saved Inspection Records (${essInspections.length})`}</span>
          </button>
        </div>
      </div>

      {activeTab === 'INSPECT' ? (
        <>
          <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-blue-600" />
                  <span>{isRTL ? 'سائٹ اور مکان کا انتخاب' : 'Target House & Site Metadata'}</span>
                </h2>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={selectedHouseId}
                  onChange={(e) => setSelectedHouseId(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-black text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none w-full sm:w-auto"
                >
                  {houses.length === 0 ? (
                    <option value="">No houses registered</option>
                  ) : (
                    houses.map((h) => {
                      const alreadyDone = !!getExistingInspection(h);
                      return (
                        <option key={h.id} value={h.id}>
                          {h.id} - {h.ownerName} ({h.district}){alreadyDone ? (isRTL ? ' — [پہلے سے مکمل]' : ' — [Already Filled]') : ''}
                        </option>
                      );
                    })
                  )}
                </select>
              </div>
            </div>

            {existingInspectionForSelected ? (
              <div className="p-5 sm:p-6 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-emerald-950">
                        {isRTL
                          ? `${selectedHouse.id} کی ای ایس ایس چیک لسٹ پہلے ہی بھری جا چکی ہے`
                          : `ESS Checklist Already Filled for ${selectedHouse.id}`}
                      </h3>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        {isRTL
                          ? 'ایک مکان کی ماحولیاتی و حفاظتی چیک لسٹ صرف ایک بار جمع کروائی جا سکتی ہے۔ دوبارہ اندراج کی اجازت نہیں ہے۔'
                          : 'This house already has a submitted 23-point Environmental & Social Safeguards record. Duplicate submission is locked.'}
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-white border border-emerald-300 text-emerald-800 shrink-0 self-start">
                    {existingInspectionForSelected.id} • {existingInspectionForSelected.score}%
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white/80 rounded-xl p-3.5 border border-emerald-100">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">{isRTL ? 'انجینئر' : 'Engineer'}</span>
                    <span className="font-bold text-slate-800">{existingInspectionForSelected.engineerName || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">{isRTL ? 'تاریخ معائنہ' : 'Inspection Date'}</span>
                    <span className="font-bold text-slate-800 ltr-isolate">{existingInspectionForSelected.inspectionDate || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">{isRTL ? 'مرحلہ' : 'Stage'}</span>
                    <span className="font-bold text-slate-800">{existingInspectionForSelected.stage || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">{isRTL ? 'نتیجہ' : 'Summary'}</span>
                    <span className="font-bold text-slate-800">
                      {existingInspectionForSelected.yesCount} Yes • {existingInspectionForSelected.noCount} No
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleExportPDF(existingInspectionForSelected)}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isRTL ? 'محفوظ پی ڈی ایف ڈاؤن لوڈ کریں' : 'Download Saved PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('HISTORY')}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{isRTL ? 'محفوظ ریکارڈز دیکھیں' : 'View Saved Records'}</span>
                  </button>
                </div>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider">{isRTL ? 'ضلع / تحصیل' : 'District / Tehsil'}</label>
                <input
                  type="text"
                  readOnly
                  value={selectedHouse ? `${selectedHouse.district}, ${selectedHouse.tehsil}` : '—'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100/80 text-xs font-bold text-slate-700"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider">{isRTL ? 'مالک کا نام' : 'Beneficiary (Owner)'}</label>
                <input
                  type="text"
                  readOnly
                  value={selectedHouse ? `${selectedHouse.ownerName} (${selectedHouse.ownerPhone})` : '—'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100/80 text-xs font-bold text-slate-700"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider">{isRTL ? 'ٹھیکیدار / مستری' : 'Contractor / Mason'}</label>
                <input
                  type="text"
                  placeholder="Enter contractor or mason name..."
                  value={contractorMason}
                  onChange={(e) => setContractorMason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider">{isRTL ? 'تاریخ معائنہ' : 'Inspection Date'}</label>
                <input
                  type="date"
                  value={inspectionDate}
                  onChange={(e) => setInspectionDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider">{isRTL ? 'فیلڈ انجینئر' : 'Field Engineer'}</label>
                <select
                  value={selectedEngineer}
                  onChange={(e) => setSelectedEngineer(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  {engineers.map((eng) => (
                    <option key={eng.id} value={eng.name}>{eng.name}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider">{isRTL ? 'تعمیر کا مرحلہ' : 'Construction Stage'}</label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {STAGE_OPTIONS.map((stage) => (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => setSelectedStage(stage)}
                      className={`px-2.5 py-2 rounded-xl text-[11px] font-black border transition text-center cursor-pointer ${
                        selectedStage === stage
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {stage}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            )}
          </div>

          {!existingInspectionForSelected && (
          <>
          {/* Live Checklist Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">{isRTL ? 'تعمیل سکور' : 'Checklist Score'}</p>
                <h3 className={`text-2xl font-black mt-0.5 ${metrics.applicable === 0 ? 'text-slate-400' : metrics.score >= 90 ? 'text-emerald-600' : metrics.score >= 75 ? 'text-amber-600' : 'text-rose-600'}`}>
                  {metrics.applicable > 0 ? `${metrics.score}%` : '0%'}
                </h3>
                <span className="text-[10px] text-slate-400 font-semibold">{metrics.answered} / 23 answered</span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-100 text-slate-600">
                <ShieldCheck className="h-6 w-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">{isRTL ? 'مکمل نکات (Yes)' : 'Passed (Yes)'}</p>
                <h3 className="text-2xl font-black text-emerald-600 mt-0.5">{metrics.yes} / 23</h3>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">{isRTL ? 'مسترد نکات (No)' : 'Rejected (No)'}</p>
                <h3 className={`text-2xl font-black mt-0.5 ${metrics.no > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                  {metrics.no}
                </h3>
              </div>
              <div className={`p-3 rounded-2xl ${metrics.no > 0 ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-400'}`}>
                <XCircle className="h-6 w-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">{isRTL ? 'ناقابل اطلاق' : 'Not Applicable (N/A)'}</p>
                <h3 className="text-2xl font-black text-slate-600 mt-0.5">{metrics.na}</h3>
              </div>
              <div className="p-3 rounded-2xl bg-slate-100 text-slate-600">
                <Info className="h-6 w-6" />
              </div>
            </div>
          </div>

          {/* 23 Checkpoints Table */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 md:p-6 bg-slate-50/80 border-b border-slate-200/80 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-sm md:text-base font-black text-slate-900 flex items-center gap-2">
                  <CheckSquare className="h-5 w-5 text-blue-600" />
                  <span>{isRTL ? '23 نکاتی ماحولیاتی و حفاظتی معائنہ' : 'Environmental & Social Safeguards (ESS) — 23 Checkpoints'}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isRTL ? 'ہر نکتہ کا جواب منتخب کریں (پہلے سے کچھ منتخب نہیں ہے)۔' : 'Select Yes, No, or N/A for each item. Unselected items start blank.'}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleMarkAll('YES')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Mark All Yes</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkAll('NO')}
                  className="px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Mark All No</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearAnswers}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black transition cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="overflow-x-auto w-full min-w-0">
              <table className="w-full border-collapse text-xs min-w-[650px]">
                <thead>
                  <tr className="bg-slate-100/70 border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-12 text-center">Sr.</th>
                    <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Inspection Item</th>
                    <th className="py-3.5 px-4 w-24 text-center text-emerald-700">Yes (Pass)</th>
                    <th className="py-3.5 px-4 w-24 text-center text-rose-700">No (Reject)</th>
                    <th className="py-3.5 px-4 w-24 text-center text-slate-600">N/A</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {ESS_CHECKLIST_ITEMS.map((item) => {
                    const currentAns = answers[item.id] || '';
                    return (
                      <tr key={item.id} className={`transition-colors hover:bg-slate-50/80 ${currentAns === 'NO' ? 'bg-rose-50/60' : ''}`}>
                        <td className="py-3.5 px-4 text-center font-black text-slate-500">{item.id}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col">
                            <span className={`font-bold leading-snug ${currentAns === 'NO' ? 'text-rose-900' : 'text-slate-800'}`}>
                              {item.text}
                            </span>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">{item.category}</span>
                              {currentAns === 'NO' && (
                                <span className="text-[10px] font-bold text-rose-600 bg-rose-100 px-2 py-0.2 rounded-md">
                                  Defect will be flagged on house
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <input
                            type="radio"
                            name={`check_${item.id}`}
                            checked={currentAns === 'YES'}
                            onChange={() => handleAnswerChange(item.id, 'YES')}
                            className="h-4 w-4 accent-emerald-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <input
                            type="radio"
                            name={`check_${item.id}`}
                            checked={currentAns === 'NO'}
                            onChange={() => handleAnswerChange(item.id, 'NO')}
                            className="h-4 w-4 accent-rose-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <input
                            type="radio"
                            name={`check_${item.id}`}
                            checked={currentAns === 'NA'}
                            onChange={() => handleAnswerChange(item.id, 'NA')}
                            className="h-4 w-4 accent-slate-600 cursor-pointer"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-6 bg-slate-50/80 border-t border-slate-200/80 space-y-3">
              <label className="text-xs font-black text-slate-700">{isRTL ? 'عمومی مشاہدات / ہدایات' : 'General Inspection Remarks:'}</label>
              <textarea
                rows={2}
                placeholder="Enter field observations or rectification notes..."
                value={generalRemarks}
                onChange={(e) => setGeneralRemarks(e.target.value)}
                className="w-full p-3 rounded-2xl border border-slate-300 bg-white text-xs text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div className="p-6 bg-slate-900 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider">Save Inspection Record to Database</h4>
                <p className="text-xs text-slate-400">
                  {selectedHouse ? `${selectedHouse.ownerName} (${selectedHouse.id})` : 'Select a house'} • {metrics.answered}/23 answered • Score: {metrics.score}%
                </p>
              </div>

              <button
                type="button"
                onClick={handleSubmitAndSendToOwner}
                disabled={submitting || !selectedHouse}
                className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-xl transition cursor-pointer disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'Saving...' : (isRTL ? 'چیک لسٹ محفوظ کریں' : 'Submit & Save ESS Inspection')}</span>
              </button>
            </div>
          </div>
          </>
          )}
        </>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex justify-between items-center">
            <div>
              <h3 className="text-base font-black text-slate-900">{isRTL ? 'محفوظ شدہ معائنہ ریکارڈز' : 'Saved ESS Inspection Records'}</h3>
              <p className="text-xs text-slate-500">{isRTL ? 'ڈیٹا بیس میں محفوظ ماحولیاتی معائنے' : 'Persisted 23-point ESS checklists from Django database'}</p>
            </div>
            <button
              onClick={() => setActiveTab('INSPECT')}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>{isRTL ? 'نیا معائنہ' : 'New Inspection'}</span>
            </button>
          </div>

          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full border-collapse text-xs min-w-[850px]">
              <thead>
                <tr className="bg-slate-100/70 border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Inspection ID</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>House ID</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Owner</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>District</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Stage</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Engineer</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Date</th>
                  <th className="py-3.5 px-4 text-center">Score</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Status</th>
                  <th className="py-3.5 px-4 text-center">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {essInspections.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400 font-semibold">
                      {isRTL ? 'ابھی تک کوئی معائنہ ریکارڈ نہیں ہے۔' : 'No ESS inspections saved yet.'}
                    </td>
                  </tr>
                ) : (
                  essInspections.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 font-black text-blue-600">{rec.id}</td>
                      <td className="py-3.5 px-4 font-mono font-black text-slate-900">{rec.houseId}</td>
                      <td className="py-3.5 px-4 font-bold text-slate-800">{rec.ownerName}</td>
                      <td className="py-3.5 px-4 text-slate-600">{rec.district}</td>
                      <td className="py-3.5 px-4 font-bold text-slate-700">{rec.stage}</td>
                      <td className="py-3.5 px-4 text-slate-700">{rec.engineerName}</td>
                      <td className="py-3.5 px-4 text-slate-500">{rec.inspectionDate}</td>
                      <td className="py-3.5 px-4 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-black ${
                          rec.score >= 90 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {rec.score}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                          rec.noCount === 0 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}>
                          {rec.noCount === 0 ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <XCircle className="h-3 w-3 text-rose-600" />}
                          <span>{rec.noCount === 0 ? 'Cleared' : `${rec.noCount} Rejected`}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleExportPDF(rec)}
                          title="Download PDF"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-700 transition cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {dispatchedNoticeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full border border-slate-200 shadow-2xl p-6 md:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className={`p-3 rounded-2xl ${dispatchedNoticeModal.isPassed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                  {dispatchedNoticeModal.isPassed ? <CheckCircle2 className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Inspection Saved ({dispatchedNoticeModal.id})
                  </span>
                  <h3 className="text-lg font-black text-slate-900">
                    {dispatchedNoticeModal.isPassed ? 'Site Cleared & Compliant' : 'Safety & ESS Defects Recorded'}
                  </h3>
                </div>
              </div>
              <button onClick={() => setDispatchedNoticeModal(null)} className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {dispatchedNoticeModal.rejectedItems && dispatchedNoticeModal.rejectedItems.length > 0 ? (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {dispatchedNoticeModal.rejectedItems.map((item) => (
                  <div key={item.id} className="p-3.5 rounded-2xl bg-rose-50/80 border border-rose-200 space-y-1 text-xs">
                    <span className="font-black text-rose-950 block">#{item.id}. {item.text}</span>
                    <p className="text-[11px] text-rose-700 font-medium">Action: {item.correctiveAction}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <p className="font-black text-sm text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  All checked ESS items passed ({dispatchedNoticeModal.score}%).
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDispatchedNoticeModal(null)}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-black hover:bg-slate-800 transition cursor-pointer"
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
