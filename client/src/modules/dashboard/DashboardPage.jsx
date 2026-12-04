import { useAuth } from "../../hooks/useAuth.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { CAPABILITIES, ROLE_LABELS } from "../../utils/roles.js";

export function DashboardPage() {
  const { user } = useAuth();
  const { can } = usePermissions();

  const capabilitiesSummary = [
    { label: "User Management", enabled: can(CAPABILITIES.MANAGE_USERS) },
    { label: "Companies", enabled: can(CAPABILITIES.VIEW_COMPANIES) },
    { label: "Contacts", enabled: can(CAPABILITIES.VIEW_CONTACTS) },
    { label: "Leads", enabled: can(CAPABILITIES.VIEW_LEADS) },
    { label: "Campaigns", enabled: can(CAPABILITIES.MANAGE_CAMPAIGNS) },
    { label: "Tasks", enabled: can(CAPABILITIES.MANAGE_TASKS) },
    { label: "Analytics", enabled: can(CAPABILITIES.VIEW_ANALYTICS) }
  ];

  return (
    <section className="mp-card" aria-labelledby="dashboard-heading">
      <h2 id="dashboard-heading" className="mp-page-title">
        Welcome, {user?.firstName}
      </h2>
      <p className="text-secondary mp-subtitle">
        Signed in as <strong>{ROLE_LABELS[user?.role] || user?.role}</strong>. Authentication,
        session rotation, CSRF protection, and RBAC enforcement are active.
      </p>

      <div className="mp-capability-grid">
        {capabilitiesSummary.map((item) => (
          <div key={item.label} className="mp-capability-item">
            <span>{item.label}</span>
            <span className="mp-badge">{item.enabled ? "Permitted" : "Restricted"}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
