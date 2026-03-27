import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useEffect, useRef } from 'react';
import { useAuthStore, useThemeStore } from '@/store';
import Layout from '@/components/Layout';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';
import ProjectsPage from '@/pages/ProjectsPage';
import ProjectDetailPage from '@/pages/ProjectDetailPage';
import UploadPage from '@/pages/UploadPage';
import ReportViewerPage from '@/pages/ReportViewerPage';
import ModernizationPage from '@/pages/ModernizationPage';
import ModernizationPlansPage from '@/pages/ModernizationPlansPage';
import ModernizationPlanPage from '@/pages/ModernizationPlanPage';
import NotFoundPage from '@/pages/NotFoundPage';


function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  const loadUser = useAuthStore((s) => s.loadUser);
  const theme = useThemeStore((s) => s.theme);
  // Guard against StrictMode double-invoke — only call loadUser once
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    loadUser();
  }, []); // loadUser is stable (Zustand action ref never changes)

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: theme === 'dark' ? '#1a1a1a' : '#171717',
            color: theme === 'dark' ? '#fafafa' : '#fafafa',
            borderRadius: '8px',
            fontSize: '0.8125rem',
            border: theme === 'dark' ? '1px solid #262626' : 'none',
          },
        }}
      />
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:id" element={<ProjectDetailPage />} />
          <Route path="upload" element={<UploadPage />} />
          <Route path="reports/:id" element={<ReportViewerPage />} />
          <Route path="modernize/:projectId" element={<ModernizationPage />} />
          <Route path="modernize/:projectId/plans" element={<ModernizationPlansPage />} />
          <Route path="modernize/:projectId/plan/:planId" element={<ModernizationPlanPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
