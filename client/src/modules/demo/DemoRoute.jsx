import { Navigate, useLocation } from "react-router-dom";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDemoAuth } from "../../hooks/useDemoAuth.js";

/**
 * Guard for all `/demo/*` workspace routes.
 * Uses `useDemoAuth()` exclusively — never checks or trusts production `useAuth()`.
 */
export function DemoRoute({ children }) {
  const { isDemoAuthenticated, isLoading } = useDemoAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingState message="Loading demo workspace..." />;
  }

  if (!isDemoAuthenticated) {
    return <Navigate to="/demo" replace state={{ from: location }} />;
  }

  return children;
}
