import { Navigate, useLocation } from "react-router-dom";
import { LoadingState } from "../common/LoadingState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { UnauthorizedPage } from "../../modules/auth/UnauthorizedPage.jsx";

export function ProtectedRoute({ children, allowedRoles = null, capability = null }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { hasRole, can } = usePermissions();
  const location = useLocation();

  if (isLoading) {
    return <LoadingState message="Verifying your session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user?.mustChangePassword && location.pathname !== "/force-password-change") {
    return <Navigate to="/force-password-change" replace />;
  }

  if (allowedRoles && !hasRole(...allowedRoles)) {
    return <UnauthorizedPage />;
  }

  if (capability && !can(capability)) {
    return <UnauthorizedPage />;
  }

  return children;
}
