import { BrowserRouter, Route, Routes, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { RealTimePage } from '@/features/realtime/RealTimePage';
import { DailyTimelinePage } from '@/features/timeline/DailyTimelinePage';
import { EventsPage } from '@/features/investigations/EventsPage';
import { EventInvestigationPage } from '@/features/investigations/EventInvestigationPage';
import { MonthlyReportsPage } from '@/features/reports/MonthlyReportsPage';
import { FacilitiesPage } from '@/features/facilities/FacilitiesPage';
import { CamerasPage } from '@/features/cameras/CamerasPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { FootageAnalysisPage } from '@/features/analysis/FootageAnalysisPage';
import { AnalysisReportPage } from '@/features/analysis/AnalysisReportPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { useAuthStore } from '@/stores/authStore';
import { canAccess } from '@/auth/access';

/** Sends visitors without a session to /login, and routes outside the user's plan back to Overview. */
function RequireAccess() {
  const session = useAuthStore((s) => s.session);
  const loc = useLocation();
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (!canAccess(session.plan, loc.pathname)) return <Navigate to="/" replace />;
  return <Outlet />;
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route element={<RequireAccess />}>
          <Route element={<AppShell />}>
            <Route index element={<OverviewPage />} />
            <Route path="monitoring" element={<RealTimePage />} />
            <Route path="analysis" element={<FootageAnalysisPage />} />
            <Route path="analysis/:analysisId" element={<AnalysisReportPage />} />
            <Route path="timeline" element={<DailyTimelinePage />} />
            <Route path="events" element={<EventsPage />} />
            <Route path="events/:eventId" element={<EventInvestigationPage />} />
            <Route path="reports" element={<MonthlyReportsPage />} />
            <Route path="facilities" element={<FacilitiesPage />} />
            <Route path="cameras" element={<CamerasPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
