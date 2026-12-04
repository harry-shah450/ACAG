import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { DashboardDataProvider } from './context/DashboardDataContext';
import { Layout } from './components/layout/Layout';
import { Login } from './pages/Login';
import { ForgotPassword } from './pages/ForgotPassword';

import { Dashboard } from './pages/Dashboard';
import { HousesManagement } from './pages/Houses/HousesManagement';
import { EngineerVisits } from './pages/EngineerVisits/EngineerVisits';
import { ReviewQueue } from './pages/Review/ReviewQueue';
import { ReviewDetail } from './pages/Review/ReviewDetail';
import { HandoverDashboard } from './pages/Handover/HandoverDashboard';
import { EngineerManagement } from './pages/Engineers/EngineerManagement';
import { SafetyManagement } from './pages/Safety/SafetyManagement';
import { EnvironmentalMonitoring } from './pages/Environmental/EnvironmentalMonitoring';
import { AIHazardDetection } from './pages/AIHazard/AIHazardDetection';
import { GISMapPage } from './pages/GIS/GISMapPage';
import { ReportsAnalytics } from './pages/Reports/ReportsAnalytics';
import { UserManagement } from './pages/Users/UserManagement';
import { NotificationsCenter } from './pages/Notifications/NotificationsCenter';
import { SettingsDashboard } from './pages/Settings/SettingsDashboard';

import { Spinner } from './components/common/Spinner';

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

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

  return children;
};

const FallbackRedirect = () => {
  const { isAuthenticated } = useAuth();
  return <Navigate to={isAuthenticated ? '/' : '/login'} replace />;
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
                <Route path="review-queue" element={<ProtectedRoute pageKey="review-queue"><ReviewQueue /></ProtectedRoute>} />
                <Route path="review/:projectId/:milestoneNo" element={<ProtectedRoute pageKey="review-queue"><ReviewDetail /></ProtectedRoute>} />
                <Route path="handover" element={<ProtectedRoute pageKey="handover"><HandoverDashboard /></ProtectedRoute>} />
                <Route path="engineers" element={<ProtectedRoute pageKey="engineers"><EngineerManagement /></ProtectedRoute>} />
                <Route path="safety" element={<ProtectedRoute pageKey="safety"><SafetyManagement /></ProtectedRoute>} />
                <Route path="environmental" element={<ProtectedRoute pageKey="environmental"><EnvironmentalMonitoring /></ProtectedRoute>} />
                <Route path="ai-hazards" element={<ProtectedRoute pageKey="ai-hazards"><AIHazardDetection /></ProtectedRoute>} />
                <Route path="gis-map" element={<ProtectedRoute pageKey="gis-map"><GISMapPage /></ProtectedRoute>} />
                <Route path="reports" element={<ProtectedRoute pageKey="reports"><ReportsAnalytics /></ProtectedRoute>} />
                <Route path="users" element={<ProtectedRoute pageKey="users"><UserManagement /></ProtectedRoute>} />
                <Route path="notifications" element={<ProtectedRoute pageKey="notifications"><NotificationsCenter /></ProtectedRoute>} />
                <Route path="settings" element={<ProtectedRoute pageKey="settings"><SettingsDashboard /></ProtectedRoute>} />

                {/* Clean Aliases */}
                <Route path="projects" element={<Navigate to="/houses" replace />} />
                <Route path="projects/:id" element={<Navigate to="/houses" replace />} />
                <Route path="compliance" element={<Navigate to="/safety" replace />} />

                <Route path="*" element={<FallbackRedirect />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </DashboardDataProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
