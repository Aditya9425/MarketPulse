import { useEffect, useState } from "react";
import {
  Activity,
  Building2,
  Clock,
  Contact,
  ExternalLink,
  Eye,
  Inbox,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  TrendingUp
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ThemeToggle } from "../../components/common/ThemeToggle.jsx";
import { useDemoAuth } from "../../hooks/useDemoAuth.js";
import { MarketPulseMark } from "../marketing/components/MarketPulseMark.jsx";
import { createDemoHandoff } from "./demo.service.js";
import "./demo.css";

const DEMO_NAV_ITEMS = [
  { to: "/demo/dashboard", label: "Dashboard", icon: LayoutGrid },
  { to: "/demo/companies", label: "Companies", icon: Building2 },
  { to: "/demo/contacts", label: "Contacts", icon: Contact },
  { to: "/demo/leads", label: "Leads", icon: TrendingUp },
  { to: "/demo/campaigns", label: "Campaigns", icon: Megaphone },
  { to: "/demo/activities", label: "Activities", icon: Activity },
  { to: "/demo/enquiries", label: "Enquiries", icon: Inbox }
];

function formatRemainingTime(expiresAt) {
  if (!expiresAt) return "";
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return "Expired";
  const totalMinutes = Math.ceil(ms / 60000);
  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
  }
  return `${totalMinutes}m left`;
}

const DEMO_HANDOFF_FRAGMENT_REGEX = /^#demoTicket=[a-f0-9]{64}$/;

/**
 * Strictly validate an Aurelia demo handoff redirect destination using URL parsing.
 * Enforces exact origin match, root pathname, empty query string, exact 64-hex
 * `#demoTicket=` fragment format, and `https:` in production builds.
 */
export function isValidHandoffRedirect(
  handoffUrl,
  targetOrigin,
  { isProd = Boolean(import.meta.env?.PROD) } = {}
) {
  if (typeof handoffUrl !== "string" || typeof targetOrigin !== "string") {
    return false;
  }
  try {
    const parsedTarget = new URL(targetOrigin);
    if (parsedTarget.origin !== targetOrigin) return false;
    if (
      isProd
        ? parsedTarget.protocol !== "https:"
        : !["http:", "https:"].includes(parsedTarget.protocol)
    ) {
      return false;
    }
    const parsedUrl = new URL(handoffUrl);
    return (
      parsedUrl.origin === parsedTarget.origin &&
      parsedUrl.pathname === "/" &&
      parsedUrl.search === "" &&
      DEMO_HANDOFF_FRAGMENT_REGEX.test(parsedUrl.hash)
    );
  } catch {
    return false;
  }
}

export function DemoLayout() {
  const { demoUser, demoMeta, logoutDemo } = useDemoAuth();
  const navigate = useNavigate();

  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [handoffError, setHandoffError] = useState("");
  const [remainingText, setRemainingText] = useState(() =>
    formatRemainingTime(demoMeta?.expiresAt)
  );

  const handleOpenAureliaDemo = async () => {
    if (handoffBusy) return;
    setHandoffError("");
    setHandoffBusy(true);
    try {
      const handoff = await createDemoHandoff();
      const targetOrigin = handoff?.targetOrigin;
      const handoffUrl = handoff?.handoffUrl;
      if (!isValidHandoffRedirect(handoffUrl, targetOrigin)) {
        throw new Error("Invalid Aurelia handoff destination returned by server");
      }
      window.location.assign(handoffUrl);
    } catch (err) {
      setHandoffError(
        err?.message || "Unable to open Aurelia ERP demo right now. Please try again."
      );
    } finally {
      setHandoffBusy(false);
    }
  };

  useEffect(() => {
    setRemainingText(formatRemainingTime(demoMeta?.expiresAt));
    if (!demoMeta?.expiresAt) return undefined;
    const interval = window.setInterval(() => {
      setRemainingText(formatRemainingTime(demoMeta.expiresAt));
    }, 30000);
    return () => window.clearInterval(interval);
  }, [demoMeta?.expiresAt]);

  const handleConfirmExit = async () => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    try {
      await logoutDemo();
    } finally {
      setLogoutBusy(false);
      setLogoutDialogOpen(false);
      navigate("/demo", { replace: true });
    }
  };

  return (
    <div className="mp-shell">
      <div className="mp-demo-banner" role="region" aria-label="Demo mode notice">
        <div className="mp-demo-banner-left">
          <span className="mp-demo-pill">
            <Eye size={12} strokeWidth={2} aria-hidden="true" />
            <span>Demo Mode</span>
          </span>
          <span className="mp-demo-banner-text">
            Isolated fictional jewellery ERP dataset &middot; Changes are disabled
          </span>
        </div>

        <div className="mp-demo-banner-right">
          <span className="mp-demo-readonly-tag">
            <Lock size={12} strokeWidth={2} aria-hidden="true" />
            <span>Read-Only</span>
          </span>
          {remainingText && (
            <span className="mp-demo-timer" aria-label="Demo session remaining time">
              <Clock size={13} strokeWidth={1.85} aria-hidden="true" />
              <span>{remainingText}</span>
            </span>
          )}
          <button
            type="button"
            className="mp-btn mp-btn-sm"
            onClick={handleOpenAureliaDemo}
            disabled={handoffBusy}
          >
            {handoffBusy ? (
              <Loader2 size={14} className="mp-login-spinner" aria-hidden="true" />
            ) : (
              <ExternalLink size={14} strokeWidth={1.85} aria-hidden="true" />
            )}
            <span>{handoffBusy ? "Opening..." : "Open Aurelia ERP Demo"}</span>
          </button>
          <button
            type="button"
            className="mp-btn mp-btn-sm"
            onClick={() => setLogoutDialogOpen(true)}
          >
            <LogOut size={14} strokeWidth={1.85} aria-hidden="true" />
            <span>Exit Demo</span>
          </button>
        </div>
      </div>

      {handoffError && (
        <div
          className="mp-demo-notice mp-demo-notice-danger"
          role="alert"
          style={{ borderRadius: 0, borderLeft: "none", borderRight: "none" }}
        >
          <span>{handoffError}</span>
        </div>
      )}

      <header className="mp-header">
        <div className="mp-brand">
          <MarketPulseMark size={24} className="mp-brand-logo" />
          <div className="mp-brand-text">
            <h1 className="mp-brand-title">MarketPulse</h1>
            <p className="mp-brand-subtitle">Interactive Demo Workspace</p>
          </div>
        </div>

        <div className="mp-header-actions">
          {demoUser && (
            <div className="mp-user-chip" aria-label="Active demo profile">
              <span className="mp-user-name">{demoUser.displayName || "Demo Explorer"}</span>
              <span className="mp-role-badge">
                {demoUser.roleLabel || "Demo Workspace (Read-Only)"}
              </span>
            </div>
          )}
          <ThemeToggle />
        </div>
      </header>

      <nav className="mp-demo-mobile-nav" aria-label="Demo navigation">
        {DEMO_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `mp-btn mp-btn-sm${isActive ? " mp-btn-primary" : ""}`}
            >
              <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="mp-dashboard-body">
        <aside className="mp-sidebar">
          <nav className="mp-nav" aria-label="Primary demo navigation">
            {DEMO_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `mp-nav-link${isActive ? " mp-nav-link-active" : ""}`
                  }
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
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
        title="Exit Demo Workspace?"
        message="This will end your current read-only demo session and return you to the demo entry screen."
        cancelLabel="Stay in Demo"
        confirmLabel="Exit Demo"
        confirmingLabel="Exiting..."
        confirmIcon={LogOut}
        confirming={logoutBusy}
        onConfirm={handleConfirmExit}
        onCancel={() => !logoutBusy && setLogoutDialogOpen(false)}
      />
    </div>
  );
}
