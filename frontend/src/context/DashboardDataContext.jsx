import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import {
  auditLogsApi,
  complianceApi,
  engineersApi,
  notificationsApi,
  projectsApi,
  settingsApi,
  visitsApi,
} from '../api/endpoints';
import {
  computeMilestoneProgress,
  formatProjectTypeLabel,
  getHousePhase,
} from '../constants/acag';

const DashboardDataContext = createContext(null);

export const DashboardDataProvider = ({ children }) => {
  const { token: authToken, setSessionTimeoutMinutes } = useAuth();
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
  const [toasts, setToasts] = useState([]);
  const toastSeqRef = useRef(0);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    if (!message) return;
    const id = ++toastSeqRef.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const [settings, setSettings] = useState({
    profile: {
      name: '',
      email: '',
      phone: '',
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

  const normalizeProjectStatus = (rawStatus) => {
    const norm = String(rawStatus || '').trim().toLowerCase().replace(/[\s_]+/g, '_');
    if (norm === 'completed' || norm === 'complete' || norm === 'handed_over') return 'Completed';
    if (norm === 'under_construction' || norm === 'in_progress' || norm === 'active') return 'Under Construction';
    if (
      norm === 're-visit' ||
      norm === 'revisit' ||
      norm === 're_visit' ||
      norm === 're-inspection' ||
      norm === 're_inspection' ||
      norm === 'reinspection_required'
    ) {
      return 'Re-Visit';
    }
    if (norm === 'approved') return 'Approved';
    if (norm === 'rejected') return 'Rejected';
    return 'Pending';
  };

  const formatBackendProject = useCallback((p) => {
    const progressPct = computeMilestoneProgress(p.milestones, p.overall_progress_pct);
    const normalizedStatus = normalizeProjectStatus(p.status);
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
      status: normalizedStatus,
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
      reInspectionRequired: normalizedStatus === 'Re-Visit',
      revisitReason: p.revisit_reason || '',
      createdAt: p.created_at ? String(p.created_at) : '',
      updatedAt: p.updated_at ? String(p.updated_at) : '',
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
      createdAt: e.created_at ? String(e.created_at) : '',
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
    const token = authToken || localStorage.getItem('access_token');
    if (!token) {
      setHouses([]);
      setEngineers([]);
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
        sysSetRes,
      ] = await Promise.allSettled([
        projectsApi.getProjects({ page_size: 500 }),
        engineersApi.getEngineers({ page_size: 500 }),
        visitsApi.list(),
        complianceApi.getIncidents(),
        complianceApi.getESSInspections(),
        complianceApi.getAIHazards(),
        notificationsApi.list(),
        auditLogsApi.list(),
        settingsApi.get(),
      ]);

      const extractList = (res) => {
        if (!res) return [];
        if (Array.isArray(res?.data?.results)) return res.data.results;
        if (Array.isArray(res?.data?.data?.results)) return res.data.data.results;
        if (Array.isArray(res?.results)) return res.results;
        if (Array.isArray(res?.data)) return res.data;
        return [];
      };

      const compareHouseIds = (a, b) =>
        String(a?.id || '').localeCompare(String(b?.id || ''), undefined, {
          numeric: true,
          sensitivity: 'base',
        });

      if (projRes.status === 'fulfilled') {
        setHouses(extractList(projRes.value).map(formatBackendProject).sort(compareHouseIds));
      } else {
        console.warn('Projects fetch failed:', projRes.reason);
      }

      if (engRes.status === 'fulfilled') {
        setEngineers(extractList(engRes.value).map(formatBackendEngineer));
      } else {
        console.warn('Engineers fetch failed:', engRes.reason);
      }

      if (visitRes.status === 'fulfilled') {
        setVisits(extractList(visitRes.value).map(formatBackendVisit));
      } else {
        console.warn('Visits fetch failed:', visitRes.reason);
      }

      if (incRes.status === 'fulfilled') {
        setSafetyIssues(extractList(incRes.value));
      } else {
        console.warn('Incidents fetch failed:', incRes.reason);
      }

      if (essRes.status === 'fulfilled') {
        setEssInspections(extractList(essRes.value));
      } else {
        console.warn('ESS inspections fetch failed:', essRes.reason);
      }

      if (aiRes.status === 'fulfilled') {
        const payload = aiRes.value?.data?.data || aiRes.value?.data || {};
        setAiHazards(Array.isArray(payload.results) ? payload.results : []);
        setAiPhotosAudited(Number(payload.total_photos_audited || 0));
      } else {
        console.warn('AI hazards fetch failed:', aiRes.reason);
      }

      if (notifRes.status === 'fulfilled') {
        setNotifications(extractList(notifRes.value));
      } else {
        console.warn('Notifications fetch failed:', notifRes.reason);
      }

      if (auditRes.status === 'fulfilled') {
        setAuditLogs(extractList(auditRes.value));
      } else {
        console.warn('Audit logs fetch failed:', auditRes.reason);
      }

      if (sysSetRes.status === 'fulfilled') {
        const cfg = sysSetRes.value?.data || sysSetRes.value || {};
        const timeoutVal = Number(cfg.session_timeout_minutes || 60);
        const maxAttemptsVal = Number(cfg.max_failed_login_attempts || 5);
        setSettings((prev) => ({
          ...prev,
          notificationToggles: {
            ...prev.notificationToggles,
            emailAlerts:
              cfg.email_on_critical_safety_hazard !== undefined
                ? Boolean(cfg.email_on_critical_safety_hazard)
                : true,
            hazardPushNotifications:
              cfg.milestone_and_handover_updates !== undefined
                ? Boolean(cfg.milestone_and_handover_updates)
                : true,
          },
          security: {
            ...prev.security,
            sessionTimeoutMinutes: timeoutVal,
            maxFailedAttempts: maxAttemptsVal,
          },
        }));
        if (setSessionTimeoutMinutes) {
          setSessionTimeoutMinutes(timeoutVal);
        }
      }
    } catch (err) {
      console.error('Failed to synchronize dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, [authToken, formatBackendEngineer, formatBackendProject, formatBackendVisit, setSessionTimeoutMinutes]);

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
      owner_email: (houseForm.ownerEmail || '').trim().toLowerCase(),
      password: houseForm.password,
      confirm_password: houseForm.confirmPassword,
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
      status: (houseForm.projectType === 'COMPLETED_HOME' || houseForm.projectType === 'COMPLETED') ? 'Completed' : 'Pending',
      remarks: houseForm.remarks || '',
    };

    try {
      const res = await projectsApi.createProject(payload);
      await fetchBackendData();
      const created = res?.data?.data || res?.data;
      const formatted = created ? formatBackendProject(created) : null;
      showToast(`House ${formatted?.id || payload.owner_name} & mobile account registered.`);
      return formatted;
    } catch (err) {
      const details = err?.response?.data?.details;
      const firstErr =
        details && typeof details === 'object'
          ? Object.values(details).flat()[0]
          : null;
      showToast(firstErr || err?.response?.data?.message || 'Failed to register house.', 'error');
      throw err;
    }
  };

  const approveHouse = async (houseId) => {
    try {
      const dbId = resolveProjectDbId(houseId);
      await projectsApi.updateProject(dbId, { status: 'Approved' });
      await fetchBackendData();
      showToast(`House ${houseId} approved.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to approve house.', 'error');
      throw err;
    }
  };

  const rejectHouse = async (houseId, reason) => {
    try {
      const dbId = resolveProjectDbId(houseId);
      await projectsApi.updateProject(dbId, {
        status: 'Rejected',
        remarks: reason || 'Application rejected during administrative review.',
      });
      await fetchBackendData();
      showToast(`House ${houseId} rejected.`, 'warning');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to reject house.', 'error');
      throw err;
    }
  };

  const assignEngineerToHouse = async (houseId, engineerId) => {
    try {
      const dbId = resolveProjectDbId(houseId);
      const eng = engineers.find((e) => String(e.id) === String(engineerId));
      await projectsApi.updateProject(dbId, {
        assigned_junior_engineer: eng ? eng.id : null,
        assigned_engineer_name: eng ? eng.name : 'Unassigned',
      });
      await fetchBackendData();
      showToast(`Assigned ${eng ? eng.name : 'engineer'} to ${houseId}.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to assign engineer.', 'error');
      throw err;
    }
  };

  const updateHouseStatus = async (houseId, newStatus, extra = {}) => {
    try {
      const dbId = resolveProjectDbId(houseId);
      await projectsApi.updateProject(dbId, { status: newStatus, ...extra });
      await fetchBackendData();
      showToast(`House ${houseId} status updated to ${newStatus}.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update house status.', 'error');
      throw err;
    }
  };

  const scheduleHouseReVisit = async (houseId, engineerId, visitDate, visitTime, reason) => {
    try {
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
      showToast(`Re-visit scheduled for ${house ? house.id : houseId}.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to schedule re-visit.', 'error');
      throw err;
    }
  };

  // --- ENGINEER OPERATIONS ---

  const addEngineer = async (engineerData) => {
    try {
      const payload = {
        sr_no: Number(engineerData.sr_no) || undefined,
        name: (engineerData.name || '').replace(/^Engr\.\s*/i, '').trim(),
        cnic: engineerData.cnic,
        email: (engineerData.email || '').trim().toLowerCase(),
        password: engineerData.password,
        confirm_password: engineerData.confirmPassword,
        phone: engineerData.phone || '',
        degree_16: engineerData.degree_16 || 'Civil Engineering',
        degree_18: engineerData.degree_18 || '',
        division: engineerData.division || 'Lahore',
        assigned_district: engineerData.assigned_district || engineerData.division || 'Lahore',
        is_active: engineerData.is_active !== false,
      };
      const res = await engineersApi.createEngineer(payload);
      await fetchBackendData();
      showToast(`Field Engineer ${payload.name} & mobile account registered.`);
      return res?.data?.data || res?.data;
    } catch (err) {
      const details = err?.response?.data?.details;
      const firstErr =
        details && typeof details === 'object'
          ? Object.values(details).flat()[0]
          : null;
      showToast(firstErr || err?.response?.data?.message || 'Failed to add engineer.', 'error');
      throw err;
    }
  };

  const updateEngineer = async (engineerId, engineerData) => {
    try {
      const payload = {
        name: (engineerData.name || '').replace(/^Engr\.\s*/i, '').trim(),
        cnic: engineerData.cnic,
        email: (engineerData.email || '').trim().toLowerCase(),
        phone: engineerData.phone || '',
        degree_16: engineerData.degree_16 || 'Civil Engineering',
        degree_18: engineerData.degree_18 || '',
        division: engineerData.division || 'Lahore',
        assigned_district: engineerData.assigned_district || engineerData.division || 'Lahore',
        is_active: engineerData.is_active !== false,
      };
      if (engineerData.password) {
        payload.password = engineerData.password;
        payload.confirm_password = engineerData.confirmPassword;
      }
      const res = await engineersApi.updateEngineer(engineerId, payload);
      await fetchBackendData();
      showToast(`Engineer ${payload.name} details updated.`);
      return res?.data?.data || res?.data;
    } catch (err) {
      const details = err?.response?.data?.details;
      const firstErr =
        details && typeof details === 'object'
          ? Object.values(details).flat()[0]
          : null;
      showToast(firstErr || err?.response?.data?.message || 'Failed to update engineer.', 'error');
      throw err;
    }
  };

  const toggleEngineerStatus = async (engineerId) => {
    const eng = engineers.find((e) => e.id === engineerId);
    if (!eng) return;
    try {
      await engineersApi.updateEngineer(engineerId, { is_active: !eng.isActive });
      await fetchBackendData();
      showToast(`${eng.name} marked as ${eng.isActive ? 'Inactive' : 'Active'}.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update engineer status.', 'error');
      throw err;
    }
  };

  const deleteEngineer = async (engineerId) => {
    const eng = engineers.find((e) => e.id === engineerId);
    try {
      await engineersApi.deleteEngineer(engineerId);
      await fetchBackendData();
      showToast(`${eng?.name || 'Engineer'} deleted permanently.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to delete engineer.', 'error');
      throw err;
    }
  };

  // --- VISIT OPERATIONS ---

  const scheduleVisit = async (visitForm) => {
    try {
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
      showToast(`Site visit scheduled for ${house ? house.id : visitForm.houseId}.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to schedule visit.', 'error');
      throw err;
    }
  };

  const approveVisitReport = async (visitId) => {
    try {
      await visitsApi.approve(visitId);
      await fetchBackendData();
      showToast('Visit report approved.');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to approve visit report.', 'error');
      throw err;
    }
  };

  const requestReInspection = async (visitId, reason) => {
    try {
      await visitsApi.reInspect(visitId, reason);
      await fetchBackendData();
      showToast('Re-inspection requested.', 'warning');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to request re-inspection.', 'error');
      throw err;
    }
  };

  // --- SAFETY, ESS & AI HAZARDS ---

  const resolveSafetyIssue = async (issueId, notes) => {
    try {
      const found = safetyIssues.find((s) => s.id === issueId || String(s.pk) === String(issueId));
      await complianceApi.resolveIncident(found ? found.pk : issueId, notes);
      await fetchBackendData();
      showToast('Safety incident resolved.');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to resolve safety incident.', 'error');
      throw err;
    }
  };

  const assignSafetyIssue = async (issueId, engineerName) => {
    try {
      const found = safetyIssues.find((s) => s.id === issueId || String(s.pk) === String(issueId));
      await complianceApi.assignIncident(found ? found.pk : issueId, engineerName);
      await fetchBackendData();
      showToast(`Safety incident assigned to ${engineerName}.`);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to assign safety incident.', 'error');
      throw err;
    }
  };

  const logSafetyViolation = async (violationData) => {
    try {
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
      showToast('Safety incident logged.');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to log safety incident.', 'error');
      throw err;
    }
  };

  const saveESSInspection = async (inspectionPayload) => {
    try {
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
      showToast('ESS/HSE inspection saved successfully.');
      return res?.data?.data || res?.data;
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to save ESS inspection.', 'error');
      throw err;
    }
  };

  const resolveAiHazard = async (hazardId) => {
    try {
      const found = aiHazards.find((h) => h.id === hazardId || String(h.pk) === String(hazardId));
      await complianceApi.resolveAIHazard(found ? found.pk : hazardId);
      await fetchBackendData();
      showToast('AI hazard flagged as resolved.');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to resolve AI hazard.', 'error');
      throw err;
    }
  };

  // --- NOTIFICATIONS ---

  const markNotificationRead = async (notifId) => {
    try {
      await notificationsApi.markRead(notifId);
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, unread: false, is_read: true } : n)));
      showToast('Notification marked as read.', 'info');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update notification.', 'error');
      throw err;
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, unread: false, is_read: true })));
      showToast('All notifications marked as read.');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to mark notifications read.', 'error');
      throw err;
    }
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

  const updateSecuritySettings = async (newSec) => {
    const res = await settingsApi.update({
      session_timeout_minutes: Number(newSec.sessionTimeoutMinutes),
      max_failed_login_attempts: Number(newSec.maxFailedAttempts),
    });
    const cfg = res?.data || {};
    const updatedSecurity = {
      sessionTimeoutMinutes: Number(cfg.session_timeout_minutes || newSec.sessionTimeoutMinutes),
      maxFailedAttempts: Number(cfg.max_failed_login_attempts || newSec.maxFailedAttempts),
    };
    setSettings((prev) => ({
      ...prev,
      security: { ...prev.security, ...updatedSecurity },
    }));
    if (setSessionTimeoutMinutes) {
      setSessionTimeoutMinutes(updatedSecurity.sessionTimeoutMinutes);
    }
    auditLogsApi.list().then((aRes) => {
      const list = aRes?.data?.results || aRes?.results || aRes?.data || [];
      if (Array.isArray(list)) setAuditLogs(list);
    }).catch(() => {});
    showToast('Security policy saved.');
    return updatedSecurity;
  };

  const updateNotificationSettings = async (newToggles) => {
    const res = await settingsApi.update({
      email_on_critical_safety_hazard: Boolean(newToggles.emailAlerts),
      milestone_and_handover_updates: Boolean(newToggles.hazardPushNotifications),
    });
    const cfg = res?.data || {};
    const updatedToggles = {
      emailAlerts:
        cfg.email_on_critical_safety_hazard !== undefined
          ? Boolean(cfg.email_on_critical_safety_hazard)
          : Boolean(newToggles.emailAlerts),
      hazardPushNotifications:
        cfg.milestone_and_handover_updates !== undefined
          ? Boolean(cfg.milestone_and_handover_updates)
          : Boolean(newToggles.hazardPushNotifications),
    };
    setSettings((prev) => ({
      ...prev,
      notificationToggles: { ...prev.notificationToggles, ...updatedToggles },
    }));
    auditLogsApi.list().then((aRes) => {
      const list = aRes?.data?.results || aRes?.results || aRes?.data || [];
      if (Array.isArray(list)) setAuditLogs(list);
    }).catch(() => {});
    showToast('Notification preferences updated.');
    return updatedToggles;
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
        showToast,
        fetchBackendData,
        addHouse,
        approveHouse,
        rejectHouse,
        assignEngineerToHouse,
        updateHouseStatus,
        scheduleHouseReVisit,
        addEngineer,
        updateEngineer,
        toggleEngineerStatus,
        deleteEngineer,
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
        updateNotificationSettings,
      }}
    >
      {children}
      {toasts.length > 0 && (
        <div className="fixed top-4 right-4 z-[300] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
          {toasts.map((toast) => {
            const variant = {
              success: {
                box: 'bg-white border-[#00512C] text-[#111C2D]',
                badge: 'bg-[#A1F5BB] text-[#00512C]',
                Icon: CheckCircle2,
              },
              error: {
                box: 'bg-white border-[#BA1A1A] text-[#111C2D]',
                badge: 'bg-[#FFDAD6] text-[#BA1A1A]',
                Icon: XCircle,
              },
              warning: {
                box: 'bg-white border-[#895000] text-[#111C2D]',
                badge: 'bg-[#FFDCBD] text-[#895000]',
                Icon: AlertTriangle,
              },
              info: {
                box: 'bg-white border-[#2563EB] text-[#111C2D]',
                badge: 'bg-[#D7E3F9] text-[#535F71]',
                Icon: Info,
              },
            }[toast.type] || {
              box: 'bg-white border-[#00512C] text-[#111C2D]',
              badge: 'bg-[#A1F5BB] text-[#00512C]',
              Icon: CheckCircle2,
            };
            const ToastIcon = variant.Icon;
            return (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border-l-4 border shadow-lg text-xs font-semibold ${variant.box}`}
              >
                <span className={`h-6 w-6 rounded-md flex items-center justify-center shrink-0 ${variant.badge}`}>
                  <ToastIcon className="h-4 w-4" />
                </span>
                <span className="flex-1 leading-snug">{toast.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="p-1 rounded hover:bg-[#FBF9F8] text-[#6F7A70] hover:text-[#111C2D] cursor-pointer"
                  aria-label="Close notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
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
