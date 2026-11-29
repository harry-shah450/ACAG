import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { DashboardDataProvider } from './context/DashboardDataContext';
import { Layout } from './components/layout/Layout';
import { Login } from './pages/Login';
import { ForgotPassword } from './pages/ForgotPassword';
import { getFirstAllowedPath } from './utils/permissions';

// 14 Core ACAG Admin Modules
import { Dashboard } from './pages/Dashboard';
import { HousesManagement } from './pages/Houses/HousesManagement';
import { EngineerVisits } from './pages/EngineerVisits/EngineerVisits';
import { EngineerManagement } from './pages/Engineers/EngineerManagement';
import { LabourManagement } from './pages/Labour/LabourManagement';
import { SafetyManagement } from './pages/Safety/SafetyManagement';
import { EnvironmentalMonitoring } from './pages/Environmental/EnvironmentalMonitoring';
import { AIHazardDetection } from './pages/AIHazard/AIHazardDetection';
import { LoanManagement } from './pages/Loans/LoanManagement';
import { GISMapPage } from './pages/GIS/GISMapPage';
import { ReportsAnalytics } from './pages/Reports/ReportsAnalytics';
import { UserManagement } from './pages/Users/UserManagement';
import { NotificationsCenter } from './pages/Notifications/NotificationsCenter';
import { SettingsDashboard } from './pages/Settings/SettingsDashboard';

import { Spinner } from './components/common/Spinner';

const ProtectedRoute = ({ children, pageKey }) => {
  const { isAuthenticated, loading, hasPageAccess, allowedPages, logout } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner message="Authenticating session..." size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (pageKey && !hasPageAccess(pageKey)) {
    const fallbackPath = getFirstAllowedPath(allowedPages);
    if (fallbackPath) {
      return <Navigate to={fallbackPath} replace />;
    }
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full border border-slate-200 shadow-lg text-center space-y-4">
          <h2 className="text-lg font-black text-slate-900">Access Restricted</h2>
          <p className="text-xs text-slate-500">
            No pages have been assigned to your Sub-Admin role yet. Please contact the Super Administrator.
          </p>
          <button
            type="button"
            onClick={logout}
            className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold cursor-pointer"
          >
            Log Out
          </button>
        </div>
      </div>
    );
  }

  return children;
};

const FallbackRedirect = () => {
  const { allowedPages } = useAuth();
  const fallbackPath = getFirstAllowedPath(allowedPages);
  return <Navigate to={fallbackPath || '/login'} replace />;
};

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <DashboardDataProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />

              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<ProtectedRoute pageKey="dashboard"><Dashboard /></ProtectedRoute>} />
                <Route path="houses" element={<ProtectedRoute pageKey="houses"><HousesManagement /></ProtectedRoute>} />
                <Route path="engineer-visits" element={<ProtectedRoute pageKey="engineer-visits"><EngineerVisits /></ProtectedRoute>} />
                <Route path="engineers" element={<ProtectedRoute pageKey="engineers"><EngineerManagement /></ProtectedRoute>} />
                <Route path="labour" element={<ProtectedRoute pageKey="labour"><LabourManagement /></ProtectedRoute>} />
                <Route path="safety" element={<ProtectedRoute pageKey="safety"><SafetyManagement /></ProtectedRoute>} />
                <Route path="environmental" element={<ProtectedRoute pageKey="environmental"><EnvironmentalMonitoring /></ProtectedRoute>} />
                <Route path="ai-hazards" element={<ProtectedRoute pageKey="ai-hazards"><AIHazardDetection /></ProtectedRoute>} />
                <Route path="loans" element={<ProtectedRoute pageKey="loans"><LoanManagement /></ProtectedRoute>} />
                <Route path="gis-map" element={<ProtectedRoute pageKey="gis-map"><GISMapPage /></ProtectedRoute>} />
                <Route path="reports" element={<ProtectedRoute pageKey="reports"><ReportsAnalytics /></ProtectedRoute>} />
                <Route path="users" element={<ProtectedRoute pageKey="users"><UserManagement /></ProtectedRoute>} />
                <Route path="notifications" element={<ProtectedRoute pageKey="notifications"><NotificationsCenter /></ProtectedRoute>} />
                <Route path="settings" element={<ProtectedRoute pageKey="settings"><SettingsDashboard /></ProtectedRoute>} />

                {/* Aliases for backwards compatibility */}
                <Route path="projects" element={<Navigate to="/houses" replace />} />
                <Route path="projects/:id" element={<Navigate to="/houses" replace />} />
                <Route path="compliance" element={<Navigate to="/safety" replace />} />
                <Route path="review-queue" element={<Navigate to="/engineer-visits" replace />} />
                <Route path="handover" element={<Navigate to="/houses" replace />} />

                {/* Fallback */}
                <Route path="*" element={<FallbackRedirect />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </DashboardDataProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
