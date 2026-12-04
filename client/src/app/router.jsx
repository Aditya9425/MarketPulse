import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "../components/auth/ProtectedRoute.jsx";
import { AuthLayout } from "../layouts/AuthLayout.jsx";
import { DashboardLayout } from "../layouts/DashboardLayout.jsx";
import { AcceptInvitationPage } from "../modules/auth/AcceptInvitationPage.jsx";
import { LoginPage } from "../modules/auth/LoginPage.jsx";
import { ProfilePage } from "../modules/auth/ProfilePage.jsx";
import { DashboardPage } from "../modules/dashboard/DashboardPage.jsx";
import { UsersManagementPage } from "../modules/users/UsersManagementPage.jsx";
import { ROLES } from "../utils/roles.js";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route
          path="/users"
          element={
            <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
              <UsersManagementPage />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
