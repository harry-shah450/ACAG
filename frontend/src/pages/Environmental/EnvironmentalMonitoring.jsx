import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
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

// Official ACAG 10-Point Compliance Checklist (6 HSE + 4 ESS) — 1-to-1 with Mobile App
export const ESS_CHECKLIST_ITEMS = [
  { id: 1, text: 'Site team wears mandatory PPE (helmets, safety shoes, gloves)', category: 'HSE — PPE', correctiveAction: 'Issue mandatory safety helmets, footwear, and protective gear on site.' },
  { id: 2, text: 'Dust masks are worn during cement mixing and dusty work', category: 'HSE — Dust Masks', correctiveAction: 'Provide dust masks/respirators during cement mixing and cutting work.' },
  { id: 3, text: 'Clean and adequate drinking water is available on site', category: 'HSE — Drinking Water', correctiveAction: 'Arrange clean, covered drinking water supply at the construction site.' },
  { id: 4, text: 'Zero child labour on site (no underage workers employed)', category: 'HSE — No Child Labour', correctiveAction: 'Zero tolerance: Immediately remove any underage person from active work areas.' },
  { id: 5, text: 'No worker injuries reported (or any injury logged and treated)', category: 'HSE — No Worker Injuries', correctiveAction: 'Provide immediate first aid, log the incident, and remove the site hazard.' },
  { id: 6, text: 'Construction debris cleared and walkways unobstructed', category: 'HSE — Debris Cleared', correctiveAction: 'Clear loose debris, nails, and stacked materials from site walkways.' },
  { id: 7, text: 'No protected trees damaged or cut on or around site', category: 'ESS — Protected Trees', correctiveAction: 'Protect existing trees and obtain forestry clearance before any trimming.' },
  { id: 8, text: 'Safe settlement clearance maintained from neighbouring houses', category: 'ESS — Settlement Clearance', correctiveAction: 'Maintain safe setback and prevent structural disturbance to adjacent homes.' },
  { id: 9, text: 'Site kept clear of drainage channels, nullahs, and waterways', category: 'ESS — Drainage / Nullah', correctiveAction: 'Remove soil, cement, and waste away from nearby drains and nullahs.' },
  { id: 10, text: 'Public right-of-way, streets, and community access remain clear', category: 'ESS — Public Right-of-Way', correctiveAction: 'Clear sand, bricks, and construction materials blocking public streets.' },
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
  const { houses, engineers, essInspections, saveESSInspection, showToast } = useDashboardData();

  const [activeTab, setActiveTab] = useState('INSPECT');
  const [selectedHouseId, setSelectedHouseId] = useState('');
  const [contractorMason, setContractorMason] = useState('');
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedEngineer, setSelectedEngineer] = useState('');
  const [selectedStage, setSelectedStage] = useState('Site Preparation');
  const [generalRemarks, setGeneralRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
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
    showNotice(`All ${ESS_CHECKLIST_ITEMS.length} checkpoints marked as ${val}.`);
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
      showToast(isRTL ? 'براہ کرم پہلے مکان منتخب کریں۔' : 'Please register or select a house first.', 'warning');
      return;
    }
    if (existingInspectionForSelected) {
      showToast(
        isRTL
          ? `اس مکان (${selectedHouse.id}) کی ای ایس ایس چیک لسٹ پہلے ہی مکمل کی جا چکی ہے۔`
          : `ESS checklist has already been filled for ${selectedHouse.id}. Duplicate submission is not allowed.`,
        'warning'
      );
      return;
    }
    if (metrics.answered === 0) {
      showToast(isRTL ? 'براہ کرم کم از کم ایک معائنہ نکتہ منتخب کریں۔' : 'Please answer at least one checklist checkpoint before submitting.', 'warning');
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
      showToast(err?.response?.data?.message || 'Failed to save ESS inspection', 'error');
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
    doc.text('Environmental & Social Safeguards (ESS / HSE) 10-Point Site Checklist', 105, 23, { align: 'center' });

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
    <div className="space-y-4">
      {toastMsg && (
        <div className="p-3 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#064E3B] text-xs font-semibold flex items-center justify-between">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg('')}><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Executive Header Strip */}
      <div className="bg-[#064E3B] rounded-[8px] px-5 py-4 text-white border border-[#047857] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#047857] text-[#ECFDF5] border border-white/20 flex items-center gap-1.5 uppercase tracking-wider">
                <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" />
                APNI CHHAT APNA GHAR (ACAG)
              </span>
            </div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              {isRTL ? 'ماحولیاتی و سماجی تحفظ (ESS / HSE) 10 نکاتی چیک لسٹ' : 'Environmental & Social Safeguards (ESS) Checklist'}
            </h1>
            <p className="text-xs text-emerald-100/90 mt-0.5 max-w-2xl">
              {isRTL
                ? 'سرکاری 10 نکاتی حفاظتی و ماحولیاتی معائنہ فارم (6 HSE + 4 ESS) — تمام جوابات ڈیٹا بیس میں محفوظ ہوتے ہیں'
                : 'Official 10-point field compliance checklist (6 HSE + 4 ESS) persisted directly to Django database with defect tracking'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleExportPDF(null)}
              disabled={!selectedHouse}
              className="px-3.5 py-1.5 rounded-md bg-white hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#064E3B]" />
              <span>{isRTL ? 'پی ڈی ایف ڈاؤن لوڈ' : 'Export Checklist PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleSubmitAndSendToOwner}
              disabled={submitting || !selectedHouse}
              className="px-4 py-1.5 rounded-md bg-[#15803D] hover:bg-[#166534] border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? 'Saving...' : (isRTL ? 'چیک لسٹ محفوظ کریں' : 'Submit Inspection')}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-white/15">
          <button
            type="button"
            onClick={() => setActiveTab('INSPECT')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'INSPECT' ? 'bg-white text-[#064E3B]' : 'text-emerald-100 hover:text-white hover:bg-[#047857]'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>{isRTL ? 'معائنہ فارم' : 'Active Checklist Form'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'HISTORY' ? 'bg-white text-[#064E3B]' : 'text-emerald-100 hover:text-white hover:bg-[#047857]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{isRTL ? `معائنہ ریکارڈز (${essInspections.length})` : `Saved Inspection Records (${essInspections.length})`}</span>
          </button>
        </div>
      </div>

      {activeTab === 'INSPECT' ? (
        <>
          <div className="bg-white rounded-[8px] p-5 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-3 border-b border-[#E2E8F0]">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <Building2 className="h-4.5 w-4.5 text-[#064E3B]" />
                  <span>{isRTL ? 'سائٹ اور مکان کا انتخاب' : 'Target House & Site Metadata'}</span>
                </h2>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={selectedHouseId}
                  onChange={(e) => setSelectedHouseId(e.target.value)}
                  className="px-3 py-1.5 rounded-md border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none w-full sm:w-auto"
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
              <div className="p-5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-md bg-[#064E3B] text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#064E3B]">
                        {isRTL
                          ? `${selectedHouse.id} کی ای ایس ایس چیک لسٹ پہلے ہی بھری جا چکی ہے`
                          : `ESS Checklist Already Filled for ${selectedHouse.id}`}
                      </h3>
                      <p className="text-xs text-[#047857] mt-0.5">
                        {isRTL
                          ? 'ایک مکان کی ماحولیاتی و حفاظتی چیک لسٹ صرف ایک بار جمع کروائی جا سکتی ہے۔ دوبارہ اندراج کی اجازت نہیں ہے۔'
                          : 'This house already has a submitted 10-point Environmental & Social Safeguards record. Duplicate submission is locked.'}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded text-xs font-bold bg-white border border-[#A7F3D0] text-[#064E3B] shrink-0 self-start">
                    {existingInspectionForSelected.id} • {existingInspectionForSelected.score}%
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white rounded-md p-3.5 border border-[#CBD5E1]">
                  <div>
                    <span className="text-[10px] font-semibold text-[#64748B] uppercase block">{isRTL ? 'انجینئر' : 'Engineer'}</span>
                    <span className="font-semibold text-[#0F172A]">{existingInspectionForSelected.engineerName || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-[#64748B] uppercase block">{isRTL ? 'تاریخ معائنہ' : 'Inspection Date'}</span>
                    <span className="font-semibold text-[#0F172A] ltr-isolate">{existingInspectionForSelected.inspectionDate || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-[#64748B] uppercase block">{isRTL ? 'مرحلہ' : 'Stage'}</span>
                    <span className="font-semibold text-[#0F172A]">{existingInspectionForSelected.stage || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-[#64748B] uppercase block">{isRTL ? 'نتیجہ' : 'Summary'}</span>
                    <span className="font-semibold text-[#0F172A]">
                      {existingInspectionForSelected.yesCount} Yes • {existingInspectionForSelected.noCount} No
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleExportPDF(existingInspectionForSelected)}
                    className="px-3.5 py-1.5 rounded-md bg-white hover:bg-[#DCFCE7] text-[#064E3B] border border-[#064E3B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isRTL ? 'محفوظ پی ڈی ایف ڈاؤن لوڈ کریں' : 'Download Saved PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('HISTORY')}
                    className="px-3.5 py-1.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{isRTL ? 'محفوظ ریکارڈز دیکھیں' : 'View Saved Records'}</span>
                  </button>
                </div>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider">{isRTL ? 'ضلع / تحصیل' : 'District / Tehsil'}</label>
                <input
                  type="text"
                  readOnly
                  value={selectedHouse ? `${selectedHouse.district}, ${selectedHouse.tehsil}` : '—'}
                  className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#475569]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider">{isRTL ? 'مالک کا نام' : 'Beneficiary (Owner)'}</label>
                <input
                  type="text"
                  readOnly
                  value={selectedHouse ? `${selectedHouse.ownerName} (${selectedHouse.ownerPhone})` : '—'}
                  className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#475569]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">{isRTL ? 'ٹھیکیدار / مستری' : 'Contractor / Mason'}</label>
                <input
                  type="text"
                  placeholder="Enter contractor or mason name..."
                  value={contractorMason}
                  onChange={(e) => setContractorMason(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">{isRTL ? 'تاریخ معائنہ' : 'Inspection Date'}</label>
                <input
                  type="date"
                  value={inspectionDate}
                  onChange={(e) => setInspectionDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">{isRTL ? 'فیلڈ انجینئر' : 'Field Engineer'}</label>
                <select
                  value={selectedEngineer}
                  onChange={(e) => setSelectedEngineer(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
                >
                  {engineers.map((eng) => (
                    <option key={eng.id} value={eng.name}>{eng.name}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="text-[11px] font-semibold text-[#0F172A] uppercase tracking-wider">{isRTL ? 'تعمیر کا مرحلہ' : 'Construction Stage'}</label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {STAGE_OPTIONS.map((stage) => (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => setSelectedStage(stage)}
                      className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border transition text-center cursor-pointer ${
                        selectedStage === stage
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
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
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{isRTL ? 'تعمیل سکور' : 'Checklist Score'}</p>
                <h3 className={`text-2xl font-bold mt-0.5 ${metrics.applicable === 0 ? 'text-[#64748B]' : metrics.score >= 90 ? 'text-[#15803D]' : metrics.score >= 75 ? 'text-[#B45309]' : 'text-[#B91C1C]'}`}>
                  {metrics.applicable > 0 ? `${metrics.score}%` : '0%'}
                </h3>
                <span className="text-[10.5px] text-[#64748B] font-medium">{metrics.answered} / {ESS_CHECKLIST_ITEMS.length} answered</span>
              </div>
              <div className="p-2.5 rounded-md bg-[#ECFDF5] text-[#064E3B] border border-[#A7F3D0]">
                <ShieldCheck className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{isRTL ? 'مکمل نکات (Yes)' : 'Passed (Yes)'}</p>
                <h3 className="text-2xl font-bold text-[#15803D] mt-0.5">{metrics.yes} / {ESS_CHECKLIST_ITEMS.length}</h3>
              </div>
              <div className="p-2.5 rounded-md bg-[#DCFCE7] text-[#15803D] border border-[#A7F3D0]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{isRTL ? 'مسترد نکات (No)' : 'Rejected (No)'}</p>
                <h3 className={`text-2xl font-bold mt-0.5 ${metrics.no > 0 ? 'text-[#B91C1C]' : 'text-[#64748B]'}`}>
                  {metrics.no}
                </h3>
              </div>
              <div className={`p-2.5 rounded-md ${metrics.no > 0 ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FCA5A5]' : 'bg-[#F8FAFC] text-[#64748B] border border-[#CBD5E1]'}`}>
                <XCircle className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-white rounded-[8px] p-4 border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{isRTL ? 'ناقابل اطلاق' : 'Not Applicable (N/A)'}</p>
                <h3 className="text-2xl font-bold text-[#475569] mt-0.5">{metrics.na}</h3>
              </div>
              <div className="p-2.5 rounded-md bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1]">
                <Info className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* 10 Checkpoints Table (6 HSE + 4 ESS) */}
          <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <CheckSquare className="h-4.5 w-4.5 text-[#064E3B]" />
                  <span>{isRTL ? '10 نکاتی ماحولیاتی و حفاظتی معائنہ (6 HSE + 4 ESS)' : 'Environmental & Social Safeguards (ESS / HSE) — 10 Checkpoints'}</span>
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {isRTL ? 'ہر نکتہ کا جواب منتخب کریں (پہلے سے کچھ منتخب نہیں ہے)۔' : 'Select Yes, No, or N/A for each item. Unselected items start blank.'}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleMarkAll('YES')}
                  className="px-3 py-1.5 rounded-md bg-[#DCFCE7] hover:bg-emerald-200 text-[#166534] border border-[#A7F3D0] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Mark All Yes</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkAll('NO')}
                  className="px-3 py-1.5 rounded-md bg-[#FEE2E2] hover:bg-red-200 text-[#991B1B] border border-[#FCA5A5] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Mark All No</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearAnswers}
                  className="px-3 py-1.5 rounded-md bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#334155] text-xs font-semibold transition cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="overflow-x-auto w-full min-w-0">
              <table className="w-full border-collapse text-xs min-w-[650px]">
                <thead>
                  <tr className="bg-[#064E3B] border-b border-[#E2E8F0] text-[11px] font-semibold text-white uppercase tracking-wider">
                    <th className="py-2.5 px-4 w-12 text-center">Sr.</th>
                    <th className={`py-2.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>Inspection Item</th>
                    <th className="py-2.5 px-4 w-24 text-center">Yes (Pass)</th>
                    <th className="py-2.5 px-4 w-24 text-center">No (Reject)</th>
                    <th className="py-2.5 px-4 w-24 text-center">N/A</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {ESS_CHECKLIST_ITEMS.map((item) => {
                    const currentAns = answers[item.id] || '';
                    return (
                      <tr key={item.id} className={`h-[40px] transition-colors hover:bg-[#ECFDF5] ${currentAns === 'NO' ? 'bg-[#FEE2E2]/40' : ''}`}>
                        <td className="py-2.5 px-4 text-center font-semibold text-[#64748B]">{item.id}</td>
                        <td className="py-2.5 px-4">
                          <div className="flex flex-col">
                            <span className={`font-semibold leading-snug ${currentAns === 'NO' ? 'text-[#991B1B]' : 'text-[#0F172A]'}`}>
                              {item.text}
                            </span>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] font-semibold text-[#64748B] uppercase tracking-wider">{item.category}</span>
                              {currentAns === 'NO' && (
                                <span className="text-[10px] font-semibold text-[#991B1B] bg-[#FEE2E2] px-2 py-0.5 rounded border border-[#FCA5A5]">
                                  Defect will be flagged on house
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <input
                            type="radio"
                            name={`check_${item.id}`}
                            checked={currentAns === 'YES'}
                            onChange={() => handleAnswerChange(item.id, 'YES')}
                            className="h-4 w-4 accent-[#15803D] cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <input
                            type="radio"
                            name={`check_${item.id}`}
                            checked={currentAns === 'NO'}
                            onChange={() => handleAnswerChange(item.id, 'NO')}
                            className="h-4 w-4 accent-[#B91C1C] cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <input
                            type="radio"
                            name={`check_${item.id}`}
                            checked={currentAns === 'NA'}
                            onChange={() => handleAnswerChange(item.id, 'NA')}
                            className="h-4 w-4 accent-[#475569] cursor-pointer"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-[#F8FAFC] border-t border-[#E2E8F0] space-y-2">
              <label className="text-xs font-semibold text-[#0F172A]">{isRTL ? 'عمومی مشاہدات / ہدایات' : 'General Inspection Remarks:'}</label>
              <textarea
                rows={2}
                placeholder="Enter field observations or rectification notes..."
                value={generalRemarks}
                onChange={(e) => setGeneralRemarks(e.target.value)}
                className="w-full p-2.5 rounded-md border border-[#CBD5E1] bg-white text-xs text-[#0F172A] focus:ring-2 focus:ring-[#064E3B] focus:border-[#064E3B] outline-none"
              />
            </div>

            <div className="p-4 bg-[#064E3B] text-white flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider">Save Inspection Record to Database</h4>
                <p className="text-xs text-emerald-100">
                  {selectedHouse ? `${selectedHouse.ownerName} (${selectedHouse.id})` : 'Select a house'} • {metrics.answered}/{ESS_CHECKLIST_ITEMS.length} answered • Score: {metrics.score}%
                </p>
              </div>

              <button
                type="button"
                onClick={handleSubmitAndSendToOwner}
                disabled={submitting || !selectedHouse}
                className="w-full sm:w-auto px-5 py-2 rounded-md bg-white hover:bg-[#ECFDF5] text-[#064E3B] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? 'Saving...' : (isRTL ? 'چیک لسٹ محفوظ کریں' : 'Submit & Save ESS Inspection')}</span>
              </button>
            </div>
          </div>
          </>
          )}
        </>
      ) : (
        <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="p-4 border-b border-[#E2E8F0] flex justify-between items-center">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">{isRTL ? 'محفوظ شدہ معائنہ ریکارڈز' : 'Saved ESS Inspection Records'}</h3>
              <p className="text-xs text-[#64748B]">{isRTL ? 'ڈیٹا بیس میں محفوظ ماحولیاتی معائنے' : 'Persisted 10-point ESS / HSE checklists from Django database'}</p>
            </div>
            <button
              onClick={() => setActiveTab('INSPECT')}
              className="px-3.5 py-1.5 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>{isRTL ? 'نیا معائنہ' : 'New Inspection'}</span>
            </button>
          </div>

          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[900px]">
              <thead>
                <tr className="bg-[#064E3B] border-b border-[#E2E8F0] text-[11px] font-semibold text-white uppercase tracking-wider">
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Inspection ID</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>House ID</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Owner</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>District</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Stage</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Engineer</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Date</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-center">Score</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>Status</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-center">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {essInspections.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-[#64748B] font-medium">
                      {isRTL ? 'ابھی تک کوئی معائنہ ریکارڈ نہیں ہے۔' : 'No ESS inspections saved yet.'}
                    </td>
                  </tr>
                ) : (
                  paginateItems(essInspections, historyPage, DEFAULT_PAGE_SIZE).paginatedItems.map((rec) => (
                    <tr key={rec.id} className="h-[44px] hover:bg-[#ECFDF5] transition align-middle">
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#1D4ED8]">{rec.id}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#064E3B]">{rec.houseId}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#0F172A]">{rec.ownerName}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-[#475569]">{rec.district}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-medium text-[#0F172A]">{rec.stage}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-[#475569]">{rec.engineerName}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[#64748B]">{rec.inspectionDate}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-center">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold border ${
                          rec.score >= 90 ? 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]' : 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                        }`}>
                          {rec.score}%
                        </span>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          rec.noCount === 0 ? 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]' : 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                        }`}>
                          {rec.noCount === 0 ? <CheckCircle2 className="h-3 w-3 text-[#15803D]" /> : <XCircle className="h-3 w-3 text-[#B91C1C]" />}
                          <span>{rec.noCount === 0 ? 'Cleared' : `${rec.noCount} Rejected`}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-center">
                        <button
                          onClick={() => handleExportPDF(rec)}
                          title="Download PDF"
                          className="p-1.5 rounded-md bg-white border border-[#CBD5E1] hover:border-[#064E3B] text-[#334155] hover:text-[#064E3B] transition cursor-pointer"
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
          <TablePagination
            totalItems={essInspections.length}
            currentPage={paginateItems(essInspections, historyPage, DEFAULT_PAGE_SIZE).currentPage}
            onPageChange={setHistoryPage}
            isRTL={isRTL}
            itemLabel="inspections"
          />
        </div>
      )}

      {dispatchedNoticeModal && (
        <div className="fixed inset-0 z-[100] !mt-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full border border-[#CBD5E1] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#064E3B] text-white border-b border-[#047857] shrink-0">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                  Inspection Saved ({dispatchedNoticeModal.id})
                </span>
                <h3 className="text-sm font-bold text-white">
                  {dispatchedNoticeModal.isPassed ? 'Site Cleared & Compliant' : 'Safety & ESS Defects Recorded'}
                </h3>
              </div>
              <button onClick={() => setDispatchedNoticeModal(null)} className="p-1 rounded-md text-emerald-100 hover:bg-[#047857] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
            {dispatchedNoticeModal.rejectedItems && dispatchedNoticeModal.rejectedItems.length > 0 ? (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {dispatchedNoticeModal.rejectedItems.map((item) => (
                  <div key={item.id} className="p-3 rounded-md bg-[#FEE2E2] border border-[#FCA5A5] space-y-1 text-xs">
                    <span className="font-bold text-[#991B1B] block">#{item.id}. {item.text}</span>
                    <p className="text-[11px] text-[#B91C1C] font-medium">Action: {item.correctiveAction}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#064E3B]">
                <p className="font-bold text-sm text-[#15803D] flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  All checked ESS items passed ({dispatchedNoticeModal.score}%).
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setDispatchedNoticeModal(null)}
                className="px-5 py-1.5 rounded-md bg-[#064E3B] text-white text-xs font-semibold hover:bg-[#047857] transition cursor-pointer"
              >
                {isRTL ? 'بند کریں' : 'Close'}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
