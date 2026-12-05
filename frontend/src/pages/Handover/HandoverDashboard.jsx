import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useDashboardData } from '../../context/DashboardDataContext';
import { handoverApi, projectsApi } from '../../api/endpoints';
import { Card } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Spinner } from '../../components/common/Spinner';
import { TablePagination, paginateItems, DEFAULT_PAGE_SIZE } from '../../components/common/TablePagination';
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
  HardHat,
  Star,
  ShieldCheck,
  Home
} from 'lucide-react';

export const HandoverDashboard = () => {
  const { user, isAdmin, isEngineer, isOwner } = useAuth();
  const { t, isRTL } = useLanguage();
  const { showToast } = useDashboardData();

  const [summary, setSummary] = useState(null);
  const [handovers, setHandovers] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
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
    satisfaction_rating: null,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [sRes, hRes] = await Promise.all([
        handoverApi.getSummary(),
        handoverApi.getHandovers({ page_size: 500 }),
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
    const sat = h.satisfaction_rating !== undefined && h.satisfaction_rating !== null
      ? h.satisfaction_rating
      : (h.occupant_details?.satisfaction_rating !== undefined ? h.occupant_details.satisfaction_rating : null);
    setChecklist({
      electricity_connected: !!h.electricity_connected,
      gas_connected: !!h.gas_connected,
      water_supply_connected: Boolean(h.water_supply_connected !== undefined ? h.water_supply_connected : h.water_connected),
      drainage_connected: !!h.drainage_connected,
      satisfaction_rating: sat,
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
      showToast('Handover utilities checklist updated.');
      fetchData();
    } catch (e) {
      showToast(e?.response?.data?.message || 'Failed to update utilities', 'error');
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
        showToast('Beneficiary signature recorded.');
      } else {
        await handoverApi.signEngineer(pid);
        showToast('Engineer signature recorded.');
      }
      setModalOpen(false);
      fetchData();
    } catch (e) {
      showToast(e?.response?.data?.message || 'Signing failed', 'error');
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
      showToast('Completion certificate downloaded.');
    } catch (e) {
      showToast(e?.response?.data?.message || 'Failed to download certificate', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Executive Header Strip */}
      <div className="rounded-[8px] bg-[#064E3B] px-5 py-3.5 text-white border border-[#047857] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
        <div className="h-9 w-9 rounded-md bg-[#047857] flex items-center justify-center text-white border border-white/15 shrink-0">
          <KeyRound className="h-4.5 w-4.5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white">{t('handoverTitle')}</h1>
          <p className="text-xs text-emerald-100/90 mt-0.5">{t('handoverDesc')}</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-[8px] bg-white border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] block">{t('totalHandedOver')}</span>
            <span className="text-2xl font-bold text-[#15803D] mt-1 block ltr-isolate">
              {summary?.total_handovers_completed !== undefined ? summary.total_handovers_completed : (summary?.total_handed_over || 0)}
            </span>
          </div>
          <div className="h-9 w-9 rounded-md bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>

        <div className="p-4 rounded-[8px] bg-white border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] block">{t('pendingHandover')}</span>
            <span className="text-2xl font-bold text-[#B45309] mt-1 block ltr-isolate">
              {summary?.pending_handover_count !== undefined ? summary.pending_handover_count : (summary?.pending_handover || 0)}
            </span>
          </div>
          <div className="h-9 w-9 rounded-md bg-[#FEF3C7] text-[#B45309] flex items-center justify-center">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="p-4 rounded-[8px] bg-white border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] block">{t('underConstructionCount')}</span>
            <span className="text-2xl font-bold text-[#1D4ED8] mt-1 block ltr-isolate">
              {summary?.under_construction_count !== undefined ? summary.under_construction_count : (summary?.total_under_construction || 0)}
            </span>
          </div>
          <div className="h-9 w-9 rounded-md bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center">
            <Building className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Handovers Table */}
      <div className="bg-white rounded-[8px] border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {loading ? (
          <Spinner message="Loading handover status..." className="h-64" />
        ) : (
          <>
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full table-auto border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#064E3B] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{t('caseId')}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{t('applicantName')}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{t('utilitiesChecklist')}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{isRTL ? 'تصدیق و درجہ بندی' : 'Elevation AI & Rating'}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{t('dualSignatures')}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-right' : 'text-left'}`}>{t('status')}</th>
                  <th className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {handovers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#64748B] font-medium">
                      {isRTL ? 'کوئی حوالگی ریکارڈ موجود نہیں ہے۔' : 'No handover records found in database.'}
                    </td>
                  </tr>
                ) : paginateItems(handovers, currentPage, DEFAULT_PAGE_SIZE).paginatedItems.map((h, idx) => {
                  const caseId = h.case_id || h.project?.case_id || '—';
                  const ownerName = h.owner_name || h.project?.owner_name || '—';
                  const waterConnected = Boolean(h.water_supply_connected !== undefined ? h.water_supply_connected : h.water_connected);
                  const benSigned = Boolean(h.beneficiary_signed || h.beneficiary_signed_at || h.beneficiary_signature);
                  const engSigned = Boolean(h.engineer_signed || h.engineer_signed_at || h.field_engineer_signature);
                  const isHandedOver = h.handover_status === 'HANDED_OVER' || Boolean(h.handover_completed);
                  const isPendingHandover = h.handover_status === 'PENDING_HANDOVER';
                  const elevAi = h.front_elevation_ai || h.occupant_details?.front_elevation_ai || {};
                  const hasElevAi = Boolean(elevAi && typeof elevAi === 'object' && Object.keys(elevAi).length > 0);
                  const satVal = h.satisfaction_rating !== undefined && h.satisfaction_rating !== null
                    ? Number(h.satisfaction_rating)
                    : (h.occupant_details?.satisfaction_rating !== undefined ? Number(h.occupant_details.satisfaction_rating) : null);
                  return (
                    <tr key={getProjectId(h) || caseId || idx} className="h-[44px] hover:bg-[#ECFDF5] transition align-middle">
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-bold text-[#064E3B] ltr-isolate">
                        {caseId}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#0F172A]">
                        <div>{ownerName}</div>
                        {h.location && (
                          <div className="text-[11px] font-normal text-[#64748B]">{h.location}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex gap-1.5">
                          <span title="Electricity" className={`p-1 rounded ${h.electricity_connected ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F1F5F9] text-[#64748B]'}`}>
                            <Zap className="h-3.5 w-3.5" />
                          </span>
                          <span title="Gas" className={`p-1 rounded ${h.gas_connected ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F1F5F9] text-[#64748B]'}`}>
                            <Flame className="h-3.5 w-3.5" />
                          </span>
                          <span title="Water" className={`p-1 rounded ${waterConnected ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F1F5F9] text-[#64748B]'}`}>
                            <Droplet className="h-3.5 w-3.5" />
                          </span>
                          <span title="Drainage" className={`p-1 rounded ${h.drainage_connected ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F1F5F9] text-[#64748B]'}`}>
                            <Waves className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-[11px]">
                        <div className="space-y-1">
                          {hasElevAi ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] text-[#064E3B] border border-[#A7F3D0] font-semibold">
                              <ShieldCheck className="h-3 w-3 text-[#15803D]" />
                              <span>
                                {elevAi.is_single_storey || elevAi.single_storey ? '1-Storey' : 'Elevation AI'}
                                {elevAi.estimated_area_sqft || elevAi.covered_area_sqft ? ` • ${elevAi.estimated_area_sqft || elevAi.covered_area_sqft} sq.ft` : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">AI Elevation Pending</span>
                          )}
                          <div className="flex items-center gap-1">
                            {satVal ? (
                              <span className="inline-flex items-center gap-0.5 font-bold text-[#92400E]">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-3 w-3 ${s <= satVal ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#CBD5E1]'}`}
                                  />
                                ))}
                                <span className="ml-1 text-[10px] text-[#475569]">({satVal}/5)</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-[#94A3B8]">No rating yet</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-[11px] font-medium">
                        <div className="space-y-0.5">
                          <div className={benSigned ? 'text-[#15803D] font-semibold' : 'text-[#64748B]'}>
                            &bull; Owner: {benSigned ? 'Signed' : 'Pending'}
                          </div>
                          <div className={engSigned ? 'text-[#15803D] font-semibold' : 'text-[#64748B]'}>
                            &bull; Engineer: {engSigned ? 'Signed' : 'Pending'}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <Badge variant={isHandedOver ? 'success' : isPendingHandover ? 'warning' : 'primary'} size="sm">
                          {isHandedOver ? 'Handed Over' : isPendingHandover ? 'Pending Handover' : 'Under Construction'}
                        </Badge>
                      </td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${isRTL ? 'text-left' : 'text-right'}`}>
                        <div className={`inline-flex items-center gap-2`}>
                        <button
                          onClick={() => handleOpenManage(h)}
                          className="px-3 py-1 rounded-md border border-[#CBD5E1] font-semibold text-xs text-[#0F172A] bg-white hover:border-[#064E3B] hover:bg-[#ECFDF5] transition cursor-pointer"
                        >
                          {t('manageHandover')}
                        </button>
                        {isHandedOver && (
                          <button
                            type="button"
                            onClick={() => handleDownloadCertificate(h)}
                            className="px-3 py-1 rounded-md bg-[#064E3B] hover:bg-[#047857] text-white font-semibold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </button>
                        )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={handovers.length}
            currentPage={paginateItems(handovers, currentPage, DEFAULT_PAGE_SIZE).currentPage}
            onPageChange={setCurrentPage}
            isRTL={isRTL}
            itemLabel="handovers"
          />
          </>
        )}
      </div>

      {/* MANAGE MODAL */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${t('manageHandover')} — ${selectedHandover?.case_id || selectedHandover?.project?.case_id || ''}`}
      >
        <div className="space-y-5 text-xs">
          {/* Summary Banner */}
          {selectedHandover && (
            <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-[#064E3B] text-white font-mono font-bold text-[11px] ltr-isolate">
                    {selectedHandover.case_id || selectedHandover.project?.case_id || '—'}
                  </span>
                  <span className="font-bold text-[#0F172A] text-sm truncate">
                    {selectedHandover.owner_name || selectedHandover.project?.owner_name || '—'}
                  </span>
                </div>
                {selectedHandover.location && (
                  <p className="text-[11px] text-[#475569] font-medium truncate">
                    {selectedHandover.location} {selectedHandover.stage ? `• ${selectedHandover.stage}` : ''}
                  </p>
                )}
              </div>
              <Badge
                variant={
                  selectedHandover.handover_status === 'HANDED_OVER'
                    ? 'success'
                    : selectedHandover.handover_status === 'PENDING_HANDOVER'
                    ? 'warning'
                    : 'primary'
                }
                size="sm"
              >
                {selectedHandover.handover_status === 'HANDED_OVER'
                  ? 'Handed Over'
                  : selectedHandover.handover_status === 'PENDING_HANDOVER'
                  ? 'Pending Handover'
                  : 'Under Construction'}
              </Badge>
            </div>
          )}

          {/* Utilities Checklist */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-black text-slate-900 text-xs uppercase tracking-wider">
                {t('utilitiesChecklist')}
              </h4>
              <span className="text-[11px] font-bold text-slate-500">
                {[
                  checklist.electricity_connected,
                  checklist.gas_connected,
                  checklist.water_supply_connected,
                  checklist.drainage_connected,
                ].filter(Boolean).length}{' '}
                / 4 {isRTL ? 'منسلک' : 'Connected'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { id: 'electricity_connected', label: t('electricity'), icon: Zap, activeColor: 'text-[#92400E] bg-[#FEF3C7]' },
                { id: 'gas_connected', label: t('gas'), icon: Flame, activeColor: 'text-[#B45309] bg-[#FEF3C7]' },
                { id: 'water_supply_connected', label: t('water'), icon: Droplet, activeColor: 'text-[#1E40AF] bg-[#DBEAFE]' },
                { id: 'drainage_connected', label: t('drainage'), icon: Waves, activeColor: 'text-[#166534] bg-[#DCFCE7]' },
              ].map((u) => {
                const Icon = u.icon;
                const checked = !!checklist[u.id];
                return (
                  <label
                    key={u.id}
                    className={`flex items-center justify-between p-3 rounded-xl border transition cursor-pointer ${
                      checked
                        ? 'bg-emerald-50/80 border-emerald-300 shadow-2xs'
                        : 'bg-slate-50/80 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                          checked ? u.activeColor : 'bg-white text-slate-400 border border-slate-200'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className={`font-bold ${checked ? 'text-emerald-950' : 'text-slate-700'}`}>
                        {u.label}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => setChecklist({ ...checklist, [u.id]: e.target.checked })}
                      className="h-4 w-4 rounded accent-emerald-600 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleSaveChecklist}
              disabled={saving}
              className="w-full py-2.5 px-4 bg-[#064E3B] hover:bg-[#047857] text-white font-bold rounded-lg shadow-sm transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{saving ? (isRTL ? 'محفوظ ہو رہا ہے...' : 'Saving...') : (isRTL ? 'سہولیات اور درجہ بندی محفوظ کریں' : 'Save Utilities & Rating')}</span>
            </button>
          </div>

          {/* Mobile Module 05: Front Elevation AI Verification & Satisfaction Rating */}
          {(() => {
            const modalElevAi = selectedHandover?.front_elevation_ai || selectedHandover?.occupant_details?.front_elevation_ai || {};
            const hasModalElev = Boolean(modalElevAi && typeof modalElevAi === 'object' && Object.keys(modalElevAi).length > 0);
            const storeyOk = modalElevAi.is_single_storey !== undefined
              ? modalElevAi.is_single_storey
              : (modalElevAi.single_storey !== undefined ? modalElevAi.single_storey : modalElevAi.floors === 1 || modalElevAi.stories === 1);
            const estArea = modalElevAi.estimated_area_sqft || modalElevAi.covered_area_sqft || modalElevAi.area_sqft;
            const roofOk = modalElevAi.roof_completed !== undefined ? modalElevAi.roof_completed : modalElevAi.roof_verified;
            const ratingVal = checklist.satisfaction_rating ? Number(checklist.satisfaction_rating) : 0;

            return (
              <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
                <h4 className="font-bold text-[#0F172A] text-xs uppercase tracking-wider flex items-center gap-2">
                  <Home className="h-4 w-4 text-[#064E3B]" />
                  <span>{isRTL ? 'فرنٹ ایلیویشن اے آئی تصدیق اور اطمینان کی درجہ بندی' : 'Front Elevation AI Verification & Beneficiary Rating'}</span>
                </h4>

                <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#334155]">
                      {isRTL ? 'موبائل ایپ ماڈیول 05 — فرنٹ ایلیویشن' : 'Mobile Module 05 — Front Elevation AI Check'}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${hasModalElev ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F1F5F9] text-[#64748B]'}`}>
                      {hasModalElev ? 'Verified on Mobile' : 'Awaiting Mobile Upload'}
                    </span>
                  </div>

                  {hasModalElev ? (
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div className="p-2 rounded bg-white border border-[#E2E8F0]">
                        <span className="text-[#64748B] block text-[10px]">Storey Check</span>
                        <span className={`font-bold ${storeyOk ? 'text-[#15803D]' : 'text-[#92400E]'}`}>
                          {storeyOk ? '1-Storey ✓' : (modalElevAi.stories ? `${modalElevAi.stories}-Storey` : 'Check Pending')}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-white border border-[#E2E8F0]">
                        <span className="text-[#64748B] block text-[10px]">Covered Area</span>
                        <span className="font-bold text-[#0F172A]">
                          {estArea ? `${estArea} sq.ft` : '≤ 800 sq.ft'}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-white border border-[#E2E8F0]">
                        <span className="text-[#64748B] block text-[10px]">Roof Status</span>
                        <span className={`font-bold ${roofOk ? 'text-[#15803D]' : 'text-[#475569]'}`}>
                          {roofOk ? 'Completed ✓' : (modalElevAi.roof_type || 'Recorded')}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#64748B]">
                      {isRTL
                        ? 'موبائل ایپ سے فرنٹ ایلیویشن کی تصویر اور رقبہ کی تصدیق موصول ہونے کے بعد یہاں ظاہر ہوگی۔'
                        : 'Single-storey, covered area (≤ 800 sq.ft), and roof completion AI checks from the mobile app appear here.'}
                    </p>
                  )}
                </div>

                {/* Satisfaction Rating (1-5) */}
                <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-[#064E3B] block">
                      {isRTL ? 'مالک مکان کا اطمینان (1 تا 5 ستارے)' : 'Beneficiary Satisfaction Rating (1–5)'}
                    </span>
                    <span className="text-[10px] text-[#475569]">
                      {ratingVal ? `Selected Rating: ${ratingVal} / 5` : 'Click stars to set or verify rating'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        onClick={() => setChecklist({ ...checklist, satisfaction_rating: starVal })}
                        className="p-1 rounded hover:bg-white transition cursor-pointer"
                        title={`${starVal} / 5`}
                      >
                        <Star
                          className={`h-5 w-5 ${
                            starVal <= ratingVal
                              ? 'fill-[#F59E0B] text-[#F59E0B]'
                              : 'text-[#CBD5E1] hover:text-[#F59E0B]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Dual Digital Signatures */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <h4 className="font-black text-slate-900 text-xs uppercase tracking-wider">
              {t('dualSignatures')}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(() => {
                const modalBenSigned = Boolean(selectedHandover?.beneficiary_signed || selectedHandover?.beneficiary_signed_at || selectedHandover?.beneficiary_signature);
                const modalEngSigned = Boolean(selectedHandover?.engineer_signed || selectedHandover?.engineer_signed_at || selectedHandover?.field_engineer_signature);
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSign('BENEFICIARY')}
                      disabled={saving || modalBenSigned}
                      className={`p-3.5 rounded-2xl border flex items-center justify-center gap-2 font-extrabold transition ${
                        modalBenSigned
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 cursor-default'
                          : 'bg-white border-blue-300 text-blue-900 hover:bg-blue-50 shadow-2xs cursor-pointer'
                      }`}
                    >
                      <UserCheck className={`h-4 w-4 ${modalBenSigned ? 'text-emerald-600' : 'text-blue-600'}`} />
                      <span>
                        {modalBenSigned
                          ? (isRTL ? 'مالک کے دستخط مکمل ✓' : 'Beneficiary Signed ✓')
                          : t('signBeneficiary')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSign('ENGINEER')}
                      disabled={saving || modalEngSigned}
                      className={`p-3.5 rounded-2xl border flex items-center justify-center gap-2 font-extrabold transition ${
                        modalEngSigned
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 cursor-default'
                          : 'bg-white border-teal-300 text-teal-900 hover:bg-teal-50 shadow-2xs cursor-pointer'
                      }`}
                    >
                      <HardHat className={`h-4 w-4 ${modalEngSigned ? 'text-emerald-600' : 'text-teal-600'}`} />
                      <span>
                        {modalEngSigned
                          ? (isRTL ? 'انجینئر کے دستخط مکمل ✓' : 'Engineer Signed ✓')
                          : t('signEngineer')}
                      </span>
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
