import api from './client';

export const authApi = {
  login: (credentials) => api.post('/auth/login/', credentials),
  logout: (refreshToken, reason) =>
    api.post('/auth/logout/', { refresh_token: refreshToken, refresh: refreshToken, reason }),
  getMe: () => api.get('/auth/me/'),
  updateMe: (data) => api.patch('/auth/me/', data),
  requestForgotPasswordOtp: (identifier) =>
    api.post('/auth/forgot-password/', { email: identifier }),
  verifyForgotPasswordOtp: (identifier, otp) =>
    api.post('/auth/verify-otp/', { email: identifier, otp }),
  resetPasswordWithToken: (data) =>
    api.post('/auth/reset-password/', data),
};

export const usersApi = {
  getUsers: (params) => api.get('/users/', { params }),
  checkAvailability: (params) => api.get('/users/check-availability/', { params }),
  getUser: (id) => api.get(`/users/${id}/`),
  createUser: (data) => api.post('/users/register/', data),
  updateUser: (id, data) => api.patch(`/users/${id}/`, data),
  deactivateUser: (id) => api.delete(`/users/${id}/`),
  activateUser: (id) => api.post(`/users/${id}/activate/`),
  deleteUser: (id) => api.delete(`/users/${id}/?permanent=true`),
};

export const engineersApi = {
  getEngineers: (params) => api.get('/engineers/', { params }),
  getEngineer: (id) => api.get(`/engineers/${id}/`),
  createEngineer: (data) => api.post('/engineers/', data),
  updateEngineer: (id, data) => api.patch(`/engineers/${id}/`, data),
  deleteEngineer: (id) => api.delete(`/engineers/${id}/`),
};

export const projectsApi = {
  getProjects: (params) => api.get('/projects/', { params }),
  getProject: (id) => api.get(`/projects/${id}/`),
  createProject: (data) => api.post('/projects/', data),
  updateProject: (id, data) => api.patch(`/projects/${id}/`, data),
  deleteProject: (id) => api.delete(`/projects/${id}/`),
  getMilestones: (id) => api.get(`/projects/${id}/milestones/`),
  completeMilestone: (id, no, data) => api.post(`/projects/${id}/milestones/${no}/complete/`, data),
  getVisits: (id) => api.get(`/projects/${id}/visits/`),
  createVisit: (id, data) => api.post(`/projects/${id}/visits/`, data),
  getPhotos: (id, milestoneNo) => api.get(`/projects/${id}/photos/`, { params: { milestone_no: milestoneNo } }),
  uploadPhotos: (id, data) => api.post(`/projects/${id}/photos/`, data),
  rateEngineer: (id, data) => api.post(`/projects/${id}/rate-engineer/`, data),
  getMobileDetails: (id) => api.get(`/projects/${id}/mobile-details/`),
  reviewMobileDocument: (id, docId, data) => api.post(`/projects/${id}/mobile-documents/${docId}/review/`, data),
  getCertificateUrl: (id) => `/projects/${id}/certificate/`,
  bulkImport: (data, isFormData = false) =>
    isFormData
      ? api.post('/projects/bulk_import/', data, { headers: { 'Content-Type': 'multipart/form-data' } })
      : api.post('/projects/bulk_import/', data),
  previewImport: (formData) =>
    api.post('/projects/preview_import/', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  downloadTemplate: () => api.get('/projects/download_template/', { responseType: 'blob' }),
};

export const visitsApi = {
  list: (params) => api.get('/visits/', { params }),
  create: (data) => api.post('/visits/', data),
  approve: (id) => api.post(`/visits/${id}/approve/`),
  reInspect: (id, reason) => api.post(`/visits/${id}/re-inspect/`, { reason }),
};

export const housesApi = {
  getHouses: (params) => api.get('/houses/', { params }),
  getHouse: (id) => api.get(`/houses/${id}/`),
  createHouse: (data) => api.post('/houses/', data),
  updateHouse: (id, data) => api.patch(`/houses/${id}/`, data),
  bulkImport: (data, isFormData = false) =>
    isFormData
      ? api.post('/houses/bulk_import/', data, { headers: { 'Content-Type': 'multipart/form-data' } })
      : api.post('/houses/bulk_import/', data),
};

export const complianceApi = {
  getScores: (id) => api.get(`/compliance/projects/${id}/scores/`),
  getHSEChecks: (id, params) => api.get(`/compliance/projects/${id}/hse/`, { params }),
  submitHSEChecklist: (id, data) => api.post(`/compliance/projects/${id}/hse/`, data),
  getESSChecks: (id, params) => api.get(`/compliance/projects/${id}/ess/`, { params }),
  submitESSChecklist: (id, data) => api.post(`/compliance/projects/${id}/ess/`, data),
  getSummary: (id) => api.get(`/compliance/projects/${id}/summary/`),
  getTrend: (id) => api.get(`/compliance/projects/${id}/trend/`),
  updateStatus: (id, data) => api.patch(`/compliance/projects/${id}/status/`, data),
  getSiteRiskRegister: (params) => api.get('/compliance/site-risk/', { params }),
  // Portal HSE incidents, 10-point ESS/HSE inspections & AI Vision hazards
  getIncidents: () => api.get('/compliance/incidents/'),
  createIncident: (data) => api.post('/compliance/incidents/', data),
  resolveIncident: (id, notes) => api.post(`/compliance/incidents/${id}/resolve/`, { resolution_notes: notes }),
  assignIncident: (id, assignedEngineer) => api.post(`/compliance/incidents/${id}/assign/`, { assigned_engineer: assignedEngineer }),
  getESSInspections: () => api.get('/compliance/ess-inspections/'),
  createESSInspection: (data) => api.post('/compliance/ess-inspections/', data),
  getAIHazards: () => api.get('/compliance/ai-hazards/'),
  resolveAIHazard: (id) => api.post(`/compliance/ai-hazards/${id}/resolve/`),
};

export const reviewApi = {
  getQueue: (params) => api.get('/review/queue/', { params }),
  getDetail: (projectId, milestoneNo) => api.get(`/review/${projectId}/${milestoneNo}/`),
  submitReview: (projectId, milestoneNo, data) => api.post(`/review/${projectId}/${milestoneNo}/submit/`, data),
  getHistory: (projectId) => api.get(`/review/projects/${projectId}/history/`),
  getAIStats: () => api.get('/compliance/ai-hazards/'),
  analyzePhoto: (data) => api.post('/ai/analyze-photo/', data),
};

export const handoverApi = {
  getSummary: () => api.get('/handover/summary/'),
  getHandovers: (params) => api.get('/handover/records/', { params }),
  getProjectHandover: (id) => api.get(`/projects/${id}/handover/`),
  checkEligibility: (id) => api.get(`/projects/${id}/handover/eligible/`),
  updateUtilities: (id, data) => api.patch(`/projects/${id}/handover/`, data),
  signBeneficiary: (id, data = {}) => api.post(`/projects/${id}/handover/sign/`, { role: 'beneficiary', ...data }),
  signEngineer: (id, data = {}) => api.post(`/projects/${id}/handover/sign/`, { role: 'engineer', ...data }),
  downloadCertificate: (id) => api.get(`/projects/${id}/certificate/`, { responseType: 'blob' }),
};

export const reportsApi = {
  downloadDPR: (params) => api.get('/reports/dpr/', { params, responseType: 'blob' }),
  downloadDistrictExcel: (params) => api.get('/reports/district-excel/', { params, responseType: 'blob' }),
  getDPRUrl: (params) => {
    const query = new URLSearchParams(params).toString();
    return `/reports/dpr/?${query}`;
  },
  getDistrictExcelUrl: (params) => {
    const query = new URLSearchParams(params).toString();
    return `/reports/district-excel/?${query}`;
  },
  getReports: (params) => api.get('/reports/', { params }),
  generateReport: (data) => api.post('/reports/generate/', data),
};

export const notificationsApi = {
  list: () => api.get('/notifications/'),
  markRead: (id) => api.post(`/notifications/${id}/read/`),
  markAllRead: () => api.post('/notifications/mark-all-read/'),
};

export const auditLogsApi = {
  list: (params) => api.get('/audit-logs/', { params }),
};

export const settingsApi = {
  get: () => api.get('/auth/system-settings/'),
  update: (data) => api.patch('/auth/system-settings/', data),
};

export const backupApi = {
  exportBackup: () => api.get('/auth/backup/export/?download=1', { responseType: 'blob' }),
  verifyOrRestore: (payload) => api.post('/auth/backup/restore/', payload),
};
