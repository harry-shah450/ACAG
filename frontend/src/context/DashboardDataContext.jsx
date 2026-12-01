import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  auditLogsApi,
  complianceApi,
  engineersApi,
  notificationsApi,
  projectsApi,
  visitsApi,
} from '../api/endpoints';
import {
  computeMilestoneProgress,
  formatProjectTypeLabel,
  getHousePhase,
} from '../constants/acag';

const DashboardDataContext = createContext(null);

export const DashboardDataProvider = ({ children }) => {
  const [houses, setHouses] = useState([]);
  const [engineers, setEngineers] = useState([]);
  const [visits, setVisits] = useState([]);
  const [safetyIssues, setSafetyIssues] = useState([]);
  const [essInspections, setEssInspections] = useState([]);
  const [aiHazards, setAiHazards] = useState([]);
  const [aiPhotosAudited, setAiPhotosAudited] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  const [settings, setSettings] = useState({
    profile: {
      name: 'Muhammad Admin',
      email: 'admin.acag@punjab.gov.pk',
      phone: '+92 300 4123456',
      designation: 'Director General / Super Admin',
      department: 'Housing & Urban Development Department, Punjab',
    },
    safetyRules: {
      mandatoryHelmet: true,
      mandatorySafetyVest: true,
      scaffoldingCheckBeforeSlab: true,
      zeroTolerancePenalty: 'Immediate Stop-Work Notice',
      maxResolutionHours: 24,
    },
    environmentalRules: {
      heatwaveThresholdC: 41,
      rainStopSlabPouring: true,
      dustControlMandatory: true,
      aqiAlertLimit: 250,
    },
    notificationToggles: {
      emailAlerts: true,
      smsAlerts: true,
      hazardPushNotifications: true,
    },
    security: {
      twoFactorRequired: true,
      sessionTimeoutMinutes: 60,
      maxFailedAttempts: 5,
    },
  });

  const formatBackendProject = useCallback((p) => {
    const progressPct = computeMilestoneProgress(p.milestones, p.overall_progress_pct);
    const photos = Array.isArray(p.photos)
      ? p.photos.map((ph) => ph.image_ref).filter(Boolean)
      : [];

    const latVal = p.latitude !== undefined && p.latitude !== null ? Number(p.latitude) : 31.5204;
    const lngVal = p.longitude !== undefined && p.longitude !== null ? Number(p.longitude) : 74.3587;
    const rawArea = p.covered_area_sqft !== undefined && p.covered_area_sqft !== null ? Number(p.covered_area_sqft) : 800;

    return {
      id: p.case_id || `ACAG-${String(p.id).padStart(6, '0')}`,
      dbId: p.id,
      ownerName: p.owner_name || 'Beneficiary',
      ownerCnic: p.owner_cnic || '',
      ownerPhone: p.owner_phone || '',
      ownerEmail: p.owner_email || '',
      address: p.address || `${p.tehsil || p.district || ''}, ${p.district || ''}`,
      division: p.division || 'Lahore',
      district: p.district || 'Lahore',
      tehsil: p.tehsil || p.district || 'Lahore',
      unionCouncil: p.union_council || '',
      projectType: p.project_type || 'VACANT_PLOT',
      projectTypeLabel: formatProjectTypeLabel(p.project_type),
      coveredArea: Math.min(rawArea, 800),
      floors: 1,
      lat: latVal,
      lng: lngVal,
      engineerId: p.assigned_junior_engineer || p.assigned_engineer || null,
      engineerName: p.assigned_engineer_name || 'Unassigned',
      status: p.status || 'Pending',
      stage: p.current_stage || 'Site Preparation',
      phase: getHousePhase({
        milestones: p.milestones,
        stage: p.current_stage,
        currentMilestoneNo: p.current_milestone_no,
      }),
      currentMilestoneNo: p.current_milestone_no || 1,
      progressPct,
      milestones: Array.isArray(p.milestones) ? p.milestones : [],
      startDate: p.start_date || (p.created_at ? String(p.created_at).split('T')[0] : ''),
      expectedCompletion: p.expected_completion_date || '',
      stageStartDate: p.stage_start_date || '',
      lastInspectionDate: p.last_inspection_date || '',
      nextInspectionDate: p.next_inspection_date || '',
      safetyStatus: p.safety_status || 'Safe',
      safetyIssuesCount: p.open_safety_issues || 0,
      lastSafetyInspection: p.last_safety_inspection || '',
      safetyRemarks: p.safety_remarks || '',
      plansStatus: p.plans_status || 'PENDING',
      environmentStatus: p.environment_status || 'PENDING',
      qualityStatus: p.quality_status || 'PENDING',
      siteRiskFlag: Boolean(p.site_risk_flag),
      environmentalRisk: p.site_risk_flag ? 'Critical' : 'Low',
      remarks: p.remarks || '',
      reInspectionRequired: p.status === 'Re-Visit',
      revisitReason: p.revisit_reason || '',
      photos,
    };
  }, []);

  const formatBackendEngineer = useCallback((e) => {
    const rawName = e.name || 'Engineer';
    const displayName = rawName.startsWith('Engr.') ? rawName : `Engr. ${rawName}`;
    return {
      id: e.id,
      srNo: e.sr_no,
      name: displayName,
      rawName,
      cnic: e.cnic || '',
      pecNo: `JE-${String(e.sr_no || e.id).padStart(4, '0')}`,
      contact: e.phone || '',
      phone: e.phone || '',
      email: e.email || '',
      degree16: e.degree_16 || '',
      degree18: e.degree_18 || '',
      assignedDivision: e.division || 'Lahore',
      assignedDistrict: e.assigned_district || '',
      status: e.is_active === false ? 'Inactive' : 'Active',
      isActive: e.is_active !== false,
      assignedHouses: Array.isArray(e.assigned_houses) ? e.assigned_houses : [],
      assignedHousesCount: Number(e.assigned_houses_count || 0),
      completedVisits: Number(e.completed_visits || 0),
      pendingVisits: Number(e.pending_visits || 0),
    };
  }, []);

  const formatBackendVisit = useCallback((v) => {
    const visitDateStr = v.visit_date ? String(v.visit_date).split('T')[0] : '';
    return {
      id: v.id,
      visitCode: v.visit_no || `VST-${v.id}`,
      projectId: v.project,
      houseId: v.case_id || v.house_id || '',
      ownerName: v.owner_name || '',
      division: v.division || '',
      district: v.district || '',
      engineerId: v.assigned_junior_engineer || v.engineer || null,
      engineerName: v.engineer_name || v.assigned_engineer_name || 'Unassigned',
      visitDate: visitDateStr,
      visitTime: v.visit_time || '10:00 AM',
      visitType: v.visit_type || v.visit_no_display || 'Routine Milestone Audit',
      stage: v.stage || 'Site Preparation',
      purpose: v.engineer_remarks || '',
      status: v.status || 'Scheduled',
      reInspectionRequired: Boolean(v.reinspection_required),
      adminApproved: Boolean(v.admin_approved),
      progressPctReported: v.progress_pct_reported || 0,
      latitude: v.latitude,
      longitude: v.longitude,
    };
  }, []);

  const fetchBackendData = useCallback(async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setHouses([]);
      setVisits([]);
      setSafetyIssues([]);
      setEssInspections([]);
      setAiHazards([]);
      setAiPhotosAudited(0);
      setNotifications([]);
      setAuditLogs([]);
      return;
    }

    setLoading(true);
    try {
      const [
        projRes,
        engRes,
        visitRes,
        incRes,
        essRes,
        aiRes,
        notifRes,
        auditRes,
      ] = await Promise.allSettled([
        projectsApi.getProjects({ page_size: 500 }),
        engineersApi.getEngineers({ page_size: 500 }),
        visitsApi.list(),
        complianceApi.getIncidents(),
        complianceApi.getESSInspections(),
        complianceApi.getAIHazards(),
        notificationsApi.list(),
        auditLogsApi.list(),
      ]);

      if (projRes.status === 'fulfilled') {
        const rawList = projRes.value?.data?.results || projRes.value?.data?.data?.results || projRes.value?.data?.data || [];
        if (Array.isArray(rawList)) {
          setHouses(rawList.map(formatBackendProject));
        }
      }

      if (engRes.status === 'fulfilled') {
        const rawEng = engRes.value?.data?.results || engRes.value?.data?.data?.results || [];
        if (Array.isArray(rawEng)) {
          setEngineers(rawEng.map(formatBackendEngineer));
        }
      }

      if (visitRes.status === 'fulfilled') {
        const rawVisits = visitRes.value?.data?.data?.results || visitRes.value?.data?.results || [];
        if (Array.isArray(rawVisits)) {
          setVisits(rawVisits.map(formatBackendVisit));
        }
      }

      if (incRes.status === 'fulfilled') {
        const rawInc = incRes.value?.data?.data?.results || incRes.value?.data?.results || [];
        if (Array.isArray(rawInc)) {
          setSafetyIssues(rawInc);
        }
      }

      if (essRes.status === 'fulfilled') {
        const rawEss = essRes.value?.data?.data?.results || essRes.value?.data?.results || [];
        if (Array.isArray(rawEss)) {
          setEssInspections(rawEss);
        }
      }

      if (aiRes.status === 'fulfilled') {
        const payload = aiRes.value?.data?.data || aiRes.value?.data || {};
        setAiHazards(Array.isArray(payload.results) ? payload.results : []);
        setAiPhotosAudited(Number(payload.total_photos_audited || 0));
      }

      if (notifRes.status === 'fulfilled') {
        const rawNotifs = notifRes.value?.data?.data?.results || notifRes.value?.data?.results || [];
        if (Array.isArray(rawNotifs)) {
          setNotifications(rawNotifs);
        }
      }

      if (auditRes.status === 'fulfilled') {
        const rawLogs = auditRes.value?.data?.data?.results || auditRes.value?.data?.results || [];
        if (Array.isArray(rawLogs)) {
          setAuditLogs(rawLogs);
        }
      }
    } catch (err) {
      console.error('Failed to synchronize dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, [formatBackendEngineer, formatBackendProject, formatBackendVisit]);

  useEffect(() => {
    fetchBackendData();
  }, [fetchBackendData]);

  // --- HOUSE OPERATIONS (Persisted to Django DB) ---

  const resolveProjectDbId = (houseId) => {
    const found = houses.find((h) => h.id === houseId || String(h.dbId) === String(houseId));
    return found ? found.dbId : houseId;
  };

  const addHouse = async (houseForm) => {
    const assignedEng = engineers.find((e) => String(e.id) === String(houseForm.engineerId));
    const payload = {
      owner_name: houseForm.ownerName,
      owner_cnic: houseForm.ownerCnic,
      owner_phone: houseForm.ownerPhone,
      owner_email: houseForm.ownerEmail || '',
      division: houseForm.division,
      district: houseForm.district,
      tehsil: houseForm.tehsil || houseForm.district,
      union_council: houseForm.unionCouncil || '',
      address: houseForm.address || `${houseForm.tehsil || houseForm.district}, ${houseForm.district}`,
      latitude: Number(houseForm.lat) || 31.5204,
      longitude: Number(houseForm.lng) || 74.3587,
      project_type: houseForm.projectType || 'VACANT_PLOT',
      covered_area_sqft: 800,
      floors: 1,
      assigned_junior_engineer: assignedEng ? assignedEng.id : null,
      assigned_engineer_name: assignedEng ? assignedEng.name : 'Unassigned',
      status: houseForm.projectType === 'COMPLETED' ? 'Completed' : 'Pending',
      remarks: houseForm.remarks || '',
    };

    const res = await projectsApi.createProject(payload);
    await fetchBackendData();
    const created = res?.data?.data || res?.data;
    return created ? formatBackendProject(created) : null;
  };

  const approveHouse = async (houseId) => {
    const dbId = resolveProjectDbId(houseId);
    await projectsApi.updateProject(dbId, { status: 'Approved' });
    await fetchBackendData();
  };

  const rejectHouse = async (houseId, reason) => {
    const dbId = resolveProjectDbId(houseId);
    await projectsApi.updateProject(dbId, {
      status: 'Rejected',
      remarks: reason || 'Application rejected during administrative review.',
    });
    await fetchBackendData();
  };

  const assignEngineerToHouse = async (houseId, engineerId) => {
    const dbId = resolveProjectDbId(houseId);
    const eng = engineers.find((e) => String(e.id) === String(engineerId));
    await projectsApi.updateProject(dbId, {
      assigned_junior_engineer: eng ? eng.id : null,
      assigned_engineer_name: eng ? eng.name : 'Unassigned',
    });
    await fetchBackendData();
  };

  const updateHouseStatus = async (houseId, newStatus, extra = {}) => {
    const dbId = resolveProjectDbId(houseId);
    await projectsApi.updateProject(dbId, { status: newStatus, ...extra });
    await fetchBackendData();
  };

  const scheduleHouseReVisit = async (houseId, engineerId, visitDate, visitTime, reason) => {
    const dbId = resolveProjectDbId(houseId);
    const house = houses.find((h) => h.id === houseId || String(h.dbId) === String(houseId));
    const eng = engineers.find((e) => String(e.id) === String(engineerId));
    await visitsApi.create({
      project: dbId,
      case_id: house ? house.id : houseId,
      assigned_junior_engineer: eng ? eng.id : null,
      assigned_engineer_name: eng ? eng.name : (house ? house.engineerName : 'Field Engineer'),
      visit_date: visitDate,
      visit_time: visitTime || '11:00 AM',
      visit_type: 'Re-Visit Verification',
      stage: house ? house.stage : 'Site Preparation',
      purpose: reason || 'Field Engineer re-inspection ordered by admin.',
      status: 'Scheduled',
      reinspection_required: true,
    });
    await fetchBackendData();
  };

  // --- ENGINEER OPERATIONS ---

  const addEngineer = async (engineerData) => {
    const payload = {
      sr_no: Number(engineerData.sr_no) || undefined,
      name: (engineerData.name || '').replace(/^Engr\.\s*/i, '').trim(),
      cnic: engineerData.cnic,
      email: engineerData.email || '',
      phone: engineerData.phone || '',
      degree_16: engineerData.degree_16 || 'Civil Engineering',
      degree_18: engineerData.degree_18 || '',
      division: engineerData.division || 'Lahore',
      assigned_district: engineerData.assigned_district || engineerData.division || 'Lahore',
      is_active: engineerData.is_active !== false,
    };
    const res = await engineersApi.createEngineer(payload);
    await fetchBackendData();
    return res?.data?.data || res?.data;
  };

  const toggleEngineerStatus = async (engineerId) => {
    const eng = engineers.find((e) => e.id === engineerId);
    if (!eng) return;
    await engineersApi.updateEngineer(engineerId, { is_active: !eng.isActive });
    await fetchBackendData();
  };

  // --- VISIT OPERATIONS ---

  const scheduleVisit = async (visitForm) => {
    const house = houses.find((h) => h.id === visitForm.houseId || String(h.dbId) === String(visitForm.houseId));
    const eng = engineers.find((e) => String(e.id) === String(visitForm.engineerId));
    await visitsApi.create({
      project: house ? house.dbId : visitForm.houseId,
      case_id: house ? house.id : visitForm.houseId,
      assigned_junior_engineer: eng ? eng.id : null,
      assigned_engineer_name: eng ? eng.name : (house ? house.engineerName : 'Field Engineer'),
      visit_date: visitForm.visitDate,
      visit_time: visitForm.visitTime || '10:00 AM',
      visit_type: visitForm.visitType || 'Routine Milestone Audit',
      stage: house ? house.stage : 'Site Preparation',
      purpose: visitForm.purpose || '',
      status: visitForm.status || 'Scheduled',
      reinspection_required: Boolean(visitForm.reInspectionRequired),
    });
    await fetchBackendData();
  };

  const approveVisitReport = async (visitId) => {
    await visitsApi.approve(visitId);
    await fetchBackendData();
  };

  const requestReInspection = async (visitId, reason) => {
    await visitsApi.reInspect(visitId, reason);
    await fetchBackendData();
  };

  // --- SAFETY, ESS & AI HAZARDS ---

  const resolveSafetyIssue = async (issueId, notes) => {
    const found = safetyIssues.find((s) => s.id === issueId || String(s.pk) === String(issueId));
    await complianceApi.resolveIncident(found ? found.pk : issueId, notes);
    await fetchBackendData();
  };

  const assignSafetyIssue = async (issueId, engineerName) => {
    const found = safetyIssues.find((s) => s.id === issueId || String(s.pk) === String(issueId));
    await complianceApi.assignIncident(found ? found.pk : issueId, engineerName);
    await fetchBackendData();
  };

  const logSafetyViolation = async (violationData) => {
    const house = houses.find((h) => h.id === violationData.houseId || String(h.dbId) === String(violationData.houseId));
    await complianceApi.createIncident({
      project_id: house ? house.dbId : null,
      house_id: violationData.houseId,
      issue_type: violationData.issueType,
      severity: violationData.severity,
      assigned_engineer: violationData.assignedEngineer,
      description: violationData.description,
      photo_path: violationData.photoUrl || '',
    });
    await fetchBackendData();
  };

  const saveESSInspection = async (inspectionPayload) => {
    const house = houses.find((h) => h.id === inspectionPayload.houseId || String(h.dbId) === String(inspectionPayload.houseId));
    const res = await complianceApi.createESSInspection({
      project_id: house ? house.dbId : null,
      house_id: inspectionPayload.houseId,
      contractor_mason: inspectionPayload.contractorMason,
      engineer_name: inspectionPayload.engineerName,
      stage: inspectionPayload.stage,
      inspection_date: inspectionPayload.inspectionDate,
      answers: inspectionPayload.answers,
      item_remarks: inspectionPayload.itemRemarks,
      rejected_items: inspectionPayload.rejectedItems,
      general_remarks: inspectionPayload.generalRemarks,
    });
    await fetchBackendData();
    return res?.data?.data || res?.data;
  };

  const resolveAiHazard = async (hazardId) => {
    const found = aiHazards.find((h) => h.id === hazardId || String(h.pk) === String(hazardId));
    await complianceApi.resolveAIHazard(found ? found.pk : hazardId);
    await fetchBackendData();
  };

  // --- NOTIFICATIONS ---

  const markNotificationRead = async (notifId) => {
    await notificationsApi.markRead(notifId);
    setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, unread: false, is_read: true } : n)));
  };

  const markAllNotificationsRead = async () => {
    await notificationsApi.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false, is_read: true })));
  };

  // --- SETTINGS HELPERS ---

  const updateProfile = (newProfile) => {
    setSettings((prev) => ({ ...prev, profile: { ...prev.profile, ...newProfile } }));
  };

  const updateSafetyRules = (newRules) => {
    setSettings((prev) => ({ ...prev, safetyRules: { ...prev.safetyRules, ...newRules } }));
  };

  const updateEnvironmentalRules = (newRules) => {
    setSettings((prev) => ({ ...prev, environmentalRules: { ...prev.environmentalRules, ...newRules } }));
  };

  const updateSecuritySettings = (newSec) => {
    setSettings((prev) => ({ ...prev, security: { ...prev.security, ...newSec } }));
  };

  return (
    <DashboardDataContext.Provider
      value={{
        houses,
        setHouses,
        engineers,
        visits,
        safetyIssues,
        essInspections,
        aiHazards,
        aiPhotosAudited,
        notifications,
        auditLogs,
        settings,
        loading,
        fetchBackendData,
        addHouse,
        approveHouse,
        rejectHouse,
        assignEngineerToHouse,
        updateHouseStatus,
        scheduleHouseReVisit,
        addEngineer,
        toggleEngineerStatus,
        scheduleVisit,
        approveVisitReport,
        requestReInspection,
        resolveSafetyIssue,
        assignSafetyIssue,
        logSafetyViolation,
        saveESSInspection,
        resolveAiHazard,
        markNotificationRead,
        markAllNotificationsRead,
        updateProfile,
        updateSafetyRules,
        updateEnvironmentalRules,
        updateSecuritySettings,
      }}
    >
      {children}
    </DashboardDataContext.Provider>
  );
};

export const useDashboardData = () => {
  const context = useContext(DashboardDataContext);
  if (!context) {
    throw new Error('useDashboardData must be used within a DashboardDataProvider');
  }
  return context;
};
