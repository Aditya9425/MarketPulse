import {
  Building2,
  Contact,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ShieldCheck,
  TrendingUp,
  UserCircle,
  Users
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ThemeToggle } from "../components/common/ThemeToggle.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { usePermissions } from "../hooks/usePermissions.js";
import { CAPABILITIES, ROLE_LABELS } from "../utils/roles.js";

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { can } = usePermissions();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, visible: true },
    {
      to: "/companies",
      label: "Companies",
      icon: Building2,
      visible: can(CAPABILITIES.VIEW_COMPANIES)
    },
    {
      to: "/contacts",
      label: "Contacts",
      icon: Contact,
      visible: can(CAPABILITIES.VIEW_CONTACTS)
    },
    {
      to: "/leads",
      label: "Leads",
      icon: TrendingUp,
      visible: can(CAPABILITIES.VIEW_LEADS)
    },
    {
      to: "/campaigns",
      label: "Campaigns",
      icon: Megaphone,
      visible: can(CAPABILITIES.MANAGE_CAMPAIGNS)
    },
    {
      to: "/users",
      label: "User Management",
      icon: Users,
      visible: can(CAPABILITIES.MANAGE_USERS)
    },
    {
      to: "/audit-logs",
      label: "Audit Logs",
      icon: FileText,
      visible: can(CAPABILITIES.VIEW_AUDIT_LOGS)
    },
    { to: "/profile", label: "Profile & Security", icon: UserCircle, visible: true }
  ].filter((item) => item.visible);

  return (
    <div className="mp-shell">
      <header className="mp-header">
        <div className="mp-brand">
          <h1 className="mp-brand-title">MarketPulse</h1>
          <p className="mp-brand-subtitle">Jewellery ERP Sales &amp; Marketing Intelligence</p>
        </div>

        <div className="mp-header-actions">
          {user && (
            <div className="mp-user-chip" aria-label="Signed in user">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>
                {user.firstName} {user.lastName}
              </span>
              <span className="mp-badge">{ROLE_LABELS[user.role] || user.role}</span>
            </div>
          )}
          <ThemeToggle />
          <button type="button" className="mp-btn" onClick={handleLogout}>
            <LogOut size={16} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <div className="mp-dashboard-body">
        <aside className="mp-sidebar" aria-label="Primary navigation">
          <nav className="mp-nav">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `mp-nav-link${isActive ? " mp-nav-link-active" : ""}`
                  }
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <main className="mp-dashboard-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
