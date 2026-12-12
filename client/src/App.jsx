import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { ErrorBoundary, ToastProvider, SkeletonLines, EmptyState, TooltipProvider } from './components';
import { StudyTrailBackdrop } from './components/ui/StudyTrailBackdrop';
import { ServerWakeNotice } from './components/ServerWakeNotice';
import { PublicLayout } from './layouts/PublicLayout';
import { AppLayout } from './layouts/AppLayout';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { RemindersProvider } from './features/reminders/RemindersContext';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const HelpPage = lazy(() => import('./pages/HelpPage'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ExamsPage = lazy(() => import('./pages/ExamsPage'));
const ExamDetailPage = lazy(() => import('./pages/ExamDetailPage'));
const SubjectSyllabusPage = lazy(() => import('./pages/SubjectSyllabusPage'));
const PlanPage = lazy(() => import('./pages/PlanPage'));
const TodayPage = lazy(() => import('./pages/TodayPage'));
const RevisionPage = lazy(() => import('./pages/RevisionPage'));
const NotesPage = lazy(() => import('./pages/NotesPage'));
const NoteDetailPage = lazy(() => import('./pages/NoteDetailPage'));
const FlashcardsPage = lazy(() => import('./pages/FlashcardsPage'));
const TestsPage = lazy(() => import('./pages/TestsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function PageLoader() {
  return (
    <div className="container" style={{ paddingTop: '32px' }}>
      <div className="surface-panel">
        <SkeletonLines count={5} />
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="container" style={{ maxWidth: '68ch', paddingTop: '48px', paddingBottom: '48px' }}>
      <EmptyState
        title="Page not found"
        description="The page you requested does not exist."
        action={
          <Link to="/" className="sp-btn sp-btn--primary">
            Go to home
          </Link>
        }
      />
    </div>
  );
}

function AppShellContainer() {
  const { user, logout } = useAuth();
  return (
    <RemindersProvider>
      <AppLayout user={user} onLogout={logout} />
    </RemindersProvider>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<ProtectedRoute allowIncompleteOnboarding />}>
          <Route path="/onboarding" element={<OnboardingPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="/app" element={<AppShellContainer />}>
            <Route index element={<DashboardPage />} />
            <Route path="today" element={<TodayPage />} />
            <Route path="plan" element={<PlanPage />} />
            <Route path="exams" element={<ExamsPage />} />
            <Route path="exams/:id" element={<ExamDetailPage />} />
            <Route path="subjects/:id" element={<SubjectSyllabusPage />} />
            <Route path="notes" element={<NotesPage />} />
            <Route path="library" element={<NotesPage />} />
            <Route path="notes/:id" element={<NoteDetailPage />} />
            <Route path="revision" element={<RevisionPage />} />
            <Route path="tests" element={<TestsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="flashcards" element={<FlashcardsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <TooltipProvider>
        <ToastProvider>
          <AuthProvider>
            <StudyTrailBackdrop />
            <ServerWakeNotice />
            <div className="sp-app-content-layer">
              <BrowserRouter>
                <AppRoutes />
              </BrowserRouter>
            </div>
          </AuthProvider>
        </ToastProvider>
      </TooltipProvider>
    </ErrorBoundary>
  );
}

export default App;
