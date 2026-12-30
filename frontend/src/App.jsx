import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PlannerProvider } from './context/PlannerContext';
import { MainLayout } from './layouts/MainLayout';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { BackendStatusBadge } from './components/common/BackendStatusBadge';
import { HomePage } from './pages/home/HomePage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ModulePreviewPage } from './pages/auth/ModulePreviewPage';
import { ProfilePage } from './pages/profile/ProfilePage';
import { PlannerPage } from './pages/planner/PlannerPage';
import { AssistantPage } from './pages/assistant/AssistantPage';
import { TripsPage } from './pages/trips/TripsPage';
import { TripDetailPage } from './pages/trips/TripDetailPage';
import { useBackendHealth } from './hooks/useBackendHealth';

function DevDiagnosticsPage() {
  const healthState = useBackendHealth();
  return (
    <section className="container" style={{ padding: '3rem 1.25rem' }}>
      <h1 style={{ fontSize: '1.4rem', marginBottom: '1rem' }}>Developer Service Diagnostics</h1>
      <BackendStatusBadge
        status={healthState.status}
        health={healthState.health}
        error={healthState.error}
        onRetry={healthState.retry}
      />
    </section>
  );
}

function AppRoutes() {
  const location = useLocation();
  const [activePanel, setActivePanel] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const panel = params.get('panel');
    if (panel === 'features' || panel === 'about') {
      setActivePanel(panel);
    } else if (location.pathname !== '/') {
      setActivePanel(null);
    }
  }, [location.pathname, location.search]);

  return (
    <MainLayout activePanel={activePanel} onOpenPanel={setActivePanel}>
      <Routes>
        <Route
          path="/"
          element={
            <HomePage
              activePanel={activePanel}
              onOpenPanel={setActivePanel}
              onClosePanel={() => setActivePanel(null)}
            />
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/planner"
          element={
            <ProtectedRoute>
              <PlannerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assistant"
          element={
            <ProtectedRoute>
              <AssistantPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips"
          element={
            <ProtectedRoute>
              <TripsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:tripId"
          element={
            <ProtectedRoute>
              <TripDetailPage />
            </ProtectedRoute>
          }
        />
        <Route path="/planner-preview" element={<ModulePreviewPage />} />
        {import.meta.env.DEV && <Route path="/dev/status" element={<DevDiagnosticsPage />} />}
        <Route path="/get-started" element={<Navigate to="/register" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MainLayout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <PlannerProvider>
          <AppRoutes />
        </PlannerProvider>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
