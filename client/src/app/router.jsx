import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "../components/auth/ProtectedRoute.jsx";
import { LoadingState } from "../components/common/LoadingState.jsx";
import { AuthLayout } from "../layouts/AuthLayout.jsx";
import { DashboardLayout } from "../layouts/DashboardLayout.jsx";
import { MarketingLayout } from "../layouts/MarketingLayout.jsx";
import { AcceptInvitationPage } from "../modules/auth/AcceptInvitationPage.jsx";
import { ForcePasswordChangePage } from "../modules/auth/ForcePasswordChangePage.jsx";
import { LoginPage } from "../modules/auth/LoginPage.jsx";
import { ProfilePage } from "../modules/auth/ProfilePage.jsx";
import { DashboardPage } from "../modules/dashboard/DashboardPage.jsx";
import { CompaniesPage } from "../modules/companies/CompaniesPage.jsx";
import { CompanyDetailsPage } from "../modules/companies/CompanyDetailsPage.jsx";
import { ContactsPage } from "../modules/contacts/ContactsPage.jsx";
import { LeadDetailsPage } from "../modules/leads/LeadDetailsPage.jsx";
import { LeadsPage } from "../modules/leads/LeadsPage.jsx";
import { AuditLogsPage } from "../modules/audit/AuditLogsPage.jsx";
import { CampaignDetailsPage } from "../modules/campaigns/CampaignDetailsPage.jsx";
import { CampaignsPage } from "../modules/campaigns/CampaignsPage.jsx";
import { UsersManagementPage } from "../modules/users/UsersManagementPage.jsx";
import { CAPABILITIES, ROLES } from "../utils/roles.js";

const LandingPage = lazy(() => import("../modules/marketing/LandingPage.jsx"));

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MarketingLayout />}>
        <Route
          path="/"
          element={
            <Suspense fallback={<LoadingState message="Loading MarketPulse..." />}>
              <LandingPage />
            </Suspense>
          }
        />
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
        <Route
          path="/force-password-change"
          element={
            <ProtectedRoute>
              <ForcePasswordChangePage />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/companies" element={<CompaniesPage />} />
        <Route path="/companies/:id" element={<CompanyDetailsPage />} />
        <Route path="/contacts" element={<ContactsPage />} />
        <Route path="/leads" element={<LeadsPage />} />
        <Route path="/leads/:id" element={<LeadDetailsPage />} />
        <Route
          path="/campaigns"
          element={
            <ProtectedRoute capability={CAPABILITIES.MANAGE_CAMPAIGNS}>
              <CampaignsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/campaigns/:campaignId"
          element={
            <ProtectedRoute capability={CAPABILITIES.MANAGE_CAMPAIGNS}>
              <CampaignDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/profile" element={<ProfilePage />} />
        <Route
          path="/users"
          element={
            <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
              <UsersManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/audit-logs"
          element={
            <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
