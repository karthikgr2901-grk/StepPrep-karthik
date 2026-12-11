import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { SkeletonLines } from '../../components';
import { useAuth } from './AuthContext';

export function ProtectedRoute({ allowIncompleteOnboarding = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: '48px' }}>
        <div className="surface-panel">
          <SkeletonLines count={5} />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!allowIncompleteOnboarding && !user.onboardingCompleted && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}
