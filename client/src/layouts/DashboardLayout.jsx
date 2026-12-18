import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Building2,
  Contact,
  FileText,
  LayoutGrid,
  LogOut,
  Megaphone,
  ShieldCheck,
  TrendingUp,
  UserCircle,
  Users
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ConfirmDialog } from "../components/common/ConfirmDialog.jsx";
import { ThemeToggle } from "../components/common/ThemeToggle.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { usePermissions } from "../hooks/usePermissions.js";
import { CAPABILITIES, ROLE_LABELS } from "../utils/roles.js";

function MarketPulseLogo() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="mp-brand-logo"
    >
      <rect x="3" y="13" width="4" height="8" rx="1.2" fill="currentColor" />
      <rect x="10" y="8" width="4" height="13" rx="1.2" fill="currentColor" />
      <rect x="17" y="3" width="4" height="18" rx="1.2" fill="currentColor" />
    </svg>
  );
}

function getUserInitials(user) {
  if (!user) return "";
  const first = (user.firstName || "").trim().charAt(0);
  const last = (user.lastName || "").trim().charAt(0);
  return `${first}${last}`.toUpperCase() || "U";
}

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const accountMenuRef = useRef(null);
  const avatarButtonRef = useRef(null);

  useEffect(() => {
    setAccountMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
        avatarButtonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountMenuOpen]);

  const handleOpenLogoutDialog = () => {
    setAccountMenuOpen(false);
    setLogoutError("");
    setLogoutDialogOpen(true);
  };

  const handleCancelLogout = () => {
    if (logoutBusy) return;
    setLogoutDialogOpen(false);
    setLogoutError("");
  };

  const handleConfirmLogout = async () => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    setLogoutError("");
    try {
      await logout();
      setLogoutDialogOpen(false);
      navigate("/login", { replace: true });
    } catch {
      setLogoutError("Unable to sign out right now. Please try again.");
    } finally {
      setLogoutBusy(false);
    }
  };

  const primaryNavItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutGrid, visible: true },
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
    }
  ].filter((item) => item.visible);

  const secondaryNavItems = [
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

  const renderNavLink = (item) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        className={({ isActive }) => `mp-nav-link${isActive ? " mp-nav-link-active" : ""}`}
      >
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        <span>{item.label}</span>
      </NavLink>
    );
  };

  return (
    <div className="mp-shell">
      <header className="mp-header">
        <div className="mp-brand">
          <MarketPulseLogo />
          <div className="mp-brand-text">
            <h1 className="mp-brand-title">MarketPulse</h1>
            <p className="mp-brand-subtitle">Sales &amp; Marketing Intelligence</p>
          </div>
        </div>

        <div className="mp-header-actions">
          {user && (
            <div className="mp-user-chip" aria-label="Signed in user">
              <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" />
              <span className="mp-user-name">
                {user.firstName} {user.lastName}
              </span>
              <span className="mp-role-badge">{ROLE_LABELS[user.role] || user.role}</span>
            </div>
          )}
          <ThemeToggle />
          <button
            type="button"
            className="mp-header-icon-btn"
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
          {user && (
            <div className="mp-account-menu-wrap" ref={accountMenuRef}>
              <button
                ref={avatarButtonRef}
                type="button"
                className="mp-avatar"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                aria-label="Account menu"
                title={`${user.firstName} ${user.lastName}`}
              >
                {getUserInitials(user)}
              </button>

              {accountMenuOpen && (
                <div className="mp-account-menu" role="menu" aria-label="Account options">
                  <div className="mp-account-menu-header">
                    <span className="mp-account-menu-name">
                      {user.firstName} {user.lastName}
                    </span>
                    {user.email && <span className="mp-account-menu-email">{user.email}</span>}
                  </div>
                  <hr className="mp-account-menu-divider" />
                  <button
                    type="button"
                    role="menuitem"
                    className="mp-account-menu-item"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/profile");
                    }}
                  >
                    <UserCircle size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Profile &amp; Security</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="mp-account-menu-item mp-account-menu-item-danger"
                    onClick={handleOpenLogoutDialog}
                  >
                    <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="mp-dashboard-body">
        <aside className="mp-sidebar" aria-label="Primary navigation">
          <nav className="mp-nav">
            {primaryNavItems.map(renderNavLink)}
            {secondaryNavItems.length > 0 && <hr className="mp-nav-divider" />}
            {secondaryNavItems.map(renderNavLink)}
          </nav>
        </aside>

        <main className="mp-dashboard-main">
          <div className="mp-dashboard-content">
            <Outlet />
          </div>
        </main>
      </div>

      <ConfirmDialog
        isOpen={logoutDialogOpen}
        title="Sign out of MarketPulse?"
        message="Are you sure you want to sign out? You will need to log in again to access your MarketPulse account."
        cancelLabel="Cancel"
        confirmLabel="Sign out"
        confirmingLabel="Signing out..."
        confirmIcon={LogOut}
        confirming={logoutBusy}
        danger
        error={logoutError}
        onConfirm={handleConfirmLogout}
        onCancel={handleCancelLogout}
      />
    </div>
  );
}
