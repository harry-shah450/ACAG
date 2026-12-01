import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { handoverApi, projectsApi } from '../../api/endpoints';
import { Card } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Spinner } from '../../components/common/Spinner';
import {
  KeyRound,
  Download,
  CheckCircle2,
  Clock,
  Zap,
  Flame,
  Droplet,
  Waves,
  FileCheck,
  Building,
  UserCheck,
  HardHat
} from 'lucide-react';

export const HandoverDashboard = () => {
  const { user, isAdmin, isEngineer, isOwner } = useAuth();
  const { t, isRTL } = useLanguage();

  const [summary, setSummary] = useState(null);
  const [handovers, setHandovers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Sign & Update Modal
  const [selectedHandover, setSelectedHandover] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checklist, setChecklist] = useState({
    electricity_connected: false,
    gas_connected: false,
    water_supply_connected: false,
    drainage_connected: false,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [sRes, hRes] = await Promise.all([
        handoverApi.getSummary(),
        handoverApi.getHandovers(),
      ]);
      setSummary(sRes?.data || null);
      setHandovers(hRes?.data?.results || hRes?.data || []);
    } catch (e) {
      console.error('Failed to load handovers', e);
    } finally {
      setLoading(false);
    }
  };

  const getProjectId = (h) => h?.project_id || h?.project?.id || h?.id;

  const handleOpenManage = (h) => {
    setSelectedHandover(h);
    setChecklist({
      electricity_connected: !!h.electricity_connected,
      gas_connected: !!h.gas_connected,
      water_supply_connected: Boolean(h.water_supply_connected !== undefined ? h.water_supply_connected : h.water_connected),
      drainage_connected: !!h.drainage_connected,
    });
    setModalOpen(true);
  };

  const handleSaveChecklist = async () => {
    const pid = getProjectId(selectedHandover);
    if (!pid) return;
    setSaving(true);
    try {
      await handoverApi.updateUtilities(pid, checklist);
      setModalOpen(false);
      fetchData();
    } catch (e) {
      alert(e?.response?.data?.message || 'Failed to update utilities');
    } finally {
      setSaving(false);
    }
  };

  const handleSign = async (type) => {
    const pid = getProjectId(selectedHandover);
    if (!pid) return;
    setSaving(true);
    try {
      if (type === 'BENEFICIARY') {
        await handoverApi.signBeneficiary(pid);
      } else {
        await handoverApi.signEngineer(pid);
      }
      setModalOpen(false);
      fetchData();
    } catch (e) {
      alert(e?.response?.data?.message || 'Signing failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCertificate = async (h) => {
    const pid = getProjectId(h);
    if (!pid) return;
    try {
      const blob = await handoverApi.downloadCertificate(pid);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Certificate_${h.case_id || h.project?.case_id || pid}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      alert(e?.response?.data?.message || 'Failed to download certificate');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner with ACAG Forest Green theme */}
      <div className="rounded-2xl bg-[#0D5C3A] p-6 text-white shadow-lg border border-emerald-600/30 flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center text-white border border-white/20 shadow-inner">
          <KeyRound className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold">{t('handoverTitle')}</h1>
          <p className="text-xs text-emerald-100 mt-0.5">{t('handoverDesc')}</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-emerald-700 text-white shadow-sm border border-emerald-600/50 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase text-emerald-200 block">{t('totalHandedOver')}</span>
            <span className="text-3xl font-black mt-1 block">
              {summary?.total_handovers_completed !== undefined ? summary.total_handovers_completed : (summary?.total_handed_over || 0)}
            </span>
          </div>
          <CheckCircle2 className="h-8 w-8 text-white/30" />
        </div>

        <div className="p-5 rounded-2xl bg-amber-500 text-slate-950 shadow-sm border border-amber-400/50 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase text-amber-950 block">{t('pendingHandover')}</span>
            <span className="text-3xl font-black mt-1 block">
              {summary?.pending_handover_count !== undefined ? summary.pending_handover_count : (summary?.pending_handover || 0)}
            </span>
          </div>
          <Clock className="h-8 w-8 text-slate-950/30" />
        </div>

        <div className="p-5 rounded-2xl bg-blue-800 text-white shadow-sm border border-blue-700/50 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase text-blue-200 block">{t('underConstructionCount')}</span>
            <span className="text-3xl font-black mt-1 block">
              {summary?.under_construction_count !== undefined ? summary.under_construction_count : (summary?.total_under_construction || 0)}
            </span>
          </div>
          <Building className="h-8 w-8 text-white/30" />
        </div>
      </div>

      {/* Handovers Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        {loading ? (
          <Spinner message="Loading handover status..." className="h-64" />
        ) : (
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full text-xs min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-slate-500 font-extrabold uppercase">
                  <th className={`py-3.5 px-6 ${isRTL ? 'text-right' : 'text-left'}`}>{t('caseId')}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{t('applicantName')}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{t('utilitiesChecklist')}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{t('dualSignatures')}</th>
                  <th className={`py-3.5 px-4 ${isRTL ? 'text-right' : 'text-left'}`}>{t('status')}</th>
                  <th className={`py-3.5 px-6 ${isRTL ? 'text-left' : 'text-right'}`}>{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {handovers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 font-bold">
                      {isRTL ? 'کوئی حوالگی ریکارڈ موجود نہیں ہے۔' : 'No handover records found in database.'}
                    </td>
                  </tr>
                ) : handovers.map((h, idx) => {
                  const caseId = h.case_id || h.project?.case_id || '—';
                  const ownerName = h.owner_name || h.project?.owner_name || '—';
                  const waterConnected = Boolean(h.water_supply_connected !== undefined ? h.water_supply_connected : h.water_connected);
                  const benSigned = Boolean(h.beneficiary_signed || h.beneficiary_signed_at || h.beneficiary_signature);
                  const engSigned = Boolean(h.engineer_signed || h.engineer_signed_at || h.field_engineer_signature);
                  const isHandedOver = h.handover_status === 'HANDED_OVER' || Boolean(h.handover_completed);
                  const isPendingHandover = h.handover_status === 'PENDING_HANDOVER';
                  return (
                    <tr key={getProjectId(h) || caseId || idx} className="hover:bg-emerald-50/30 transition">
                      <td className="py-4 px-6 font-mono font-black text-emerald-950 ltr-isolate">
                        {caseId}
                      </td>
                      <td className="py-4 px-4 font-bold text-slate-900">
                        <div>{ownerName}</div>
                        {h.location && (
                          <div className="text-[11px] font-normal text-slate-400 mt-0.5">{h.location}</div>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex gap-2">
                          <span title="Electricity" className={`p-1 rounded-md ${h.electricity_connected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                            <Zap className="h-3.5 w-3.5" />
                          </span>
                          <span title="Gas" className={`p-1 rounded-md ${h.gas_connected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                            <Flame className="h-3.5 w-3.5" />
                          </span>
                          <span title="Water" className={`p-1 rounded-md ${waterConnected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                            <Droplet className="h-3.5 w-3.5" />
                          </span>
                          <span title="Drainage" className={`p-1 rounded-md ${h.drainage_connected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                            <Waves className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-[11px] font-bold">
                        <div className="space-y-0.5">
                          <div className={benSigned ? 'text-emerald-700' : 'text-slate-400'}>
                            &bull; Owner: {benSigned ? 'Signed' : 'Pending'}
                          </div>
                          <div className={engSigned ? 'text-emerald-700' : 'text-slate-400'}>
                            &bull; Engineer: {engSigned ? 'Signed' : 'Pending'}
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <Badge variant={isHandedOver ? 'success' : isPendingHandover ? 'warning' : 'info'} size="sm">
                          {isHandedOver ? 'Handed Over' : isPendingHandover ? 'Pending Handover' : 'Under Construction'}
                        </Badge>
                      </td>
                      <td className={`py-4 px-6 ${isRTL ? 'text-left' : 'text-right'} space-x-2`}>
                        <button
                          onClick={() => handleOpenManage(h)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-xs text-slate-700 bg-white hover:bg-slate-50 transition cursor-pointer"
                        >
                          {t('manageHandover')}
                        </button>
                        {isHandedOver && (
                          <button
                            type="button"
                            onClick={() => handleDownloadCertificate(h)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MANAGE MODAL */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${t('manageHandover')}${isRTL ? '' : ' (حوالگی کا انتظام)'} - ${selectedHandover?.case_id || selectedHandover?.project?.case_id || ''}`}
      >
        <div className="space-y-5 text-xs">
          <div>
            <h3 className="font-bold text-slate-800 mb-2 flex items-center justify-between">
              <span>{t('utilitiesChecklist')}</span>
              {!isRTL && <span className="font-semibold text-slate-500">(بنیادی سہولیات کی فہرست)</span>}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'electricity_connected', label: `${t('electricity')}${isRTL ? '' : ' (بجلی)'}` },
                { id: 'gas_connected', label: `${t('gas')}${isRTL ? '' : ' (گیس)'}` },
                { id: 'water_supply_connected', label: `${t('water')}${isRTL ? '' : ' (پانی)'}` },
                { id: 'drainage_connected', label: `${t('drainage')}${isRTL ? '' : ' (نکاسی آب)'}` },
              ].map((u) => (
                <label key={u.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <span className="font-semibold text-slate-700">{u.label}</span>
                  <input
                    type="checkbox"
                    checked={!!checklist[u.id]}
                    onChange={(e) => setChecklist({ ...checklist, [u.id]: e.target.checked })}
                    className="h-4 w-4 rounded text-emerald-700"
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSaveChecklist}
              disabled={saving}
              className="mt-3 w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl cursor-pointer"
            >
              {t('save')}{isRTL ? '' : ' (محفوظ کریں)'}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="font-bold text-slate-800 mb-2 flex items-center justify-between">
              <span>{t('dualSignatures')}</span>
              {!isRTL && <span className="font-semibold text-slate-500">(دوہرے دستخط)</span>}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {(() => {
                const modalBenSigned = Boolean(selectedHandover?.beneficiary_signed || selectedHandover?.beneficiary_signed_at || selectedHandover?.beneficiary_signature);
                const modalEngSigned = Boolean(selectedHandover?.engineer_signed || selectedHandover?.engineer_signed_at || selectedHandover?.field_engineer_signature);
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSign('BENEFICIARY')}
                      disabled={saving || modalBenSigned}
                      className={`p-3 rounded-xl border text-center font-bold transition ${
                        modalBenSigned
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 cursor-default'
                          : 'bg-white border-blue-200 text-blue-900 hover:bg-blue-50 cursor-pointer'
                      }`}
                    >
                      {modalBenSigned ? '✓ Beneficiary Signed (دستخط ہو گئے)' : `${t('signBeneficiary')}${isRTL ? '' : ' (مالک کے دستخط)'}`}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSign('ENGINEER')}
                      disabled={saving || modalEngSigned}
                      className={`p-3 rounded-xl border text-center font-bold transition ${
                        modalEngSigned
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 cursor-default'
                          : 'bg-white border-teal-200 text-teal-900 hover:bg-teal-50 cursor-pointer'
                      }`}
                    >
                      {modalEngSigned ? '✓ Engineer Signed (دستخط ہو گئے)' : `${t('signEngineer')}${isRTL ? '' : ' (انجینئر کے دستخط)'}`}
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
