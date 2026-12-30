import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Database,
  Eye,
  Loader2,
  Lock,
  ShieldCheck
} from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { ThemeToggle } from "../../components/common/ThemeToggle.jsx";
import { useDemoAuth } from "../../hooks/useDemoAuth.js";
import { MarketPulseMark } from "../marketing/components/MarketPulseMark.jsx";
import "./demo.css";

export function DemoEntryPage() {
  const {
    isDemoAuthenticated,
    isLoading,
    demoStatus,
    demoNotice,
    demoNoticeTone,
    checkDemoStatus,
    clearDemoNotice,
    startDemo
  } = useDemoAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [statusLoading, setStatusLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setStatusLoading(true);
    checkDemoStatus({ signal: controller.signal }).finally(() => {
      if (!controller.signal.aborted) {
        setStatusLoading(false);
      }
    });
    return () => controller.abort();
  }, [checkDemoStatus]);

  if (!isLoading && isDemoAuthenticated) {
    const target = location.state?.from?.pathname;
    const redirectTo = target && target.startsWith("/demo/") ? target : "/demo/dashboard";
    return <Navigate to={redirectTo} replace />;
  }

  const demoAvailable = Boolean(demoStatus?.enabled && demoStatus?.available);

  const handleStartDemo = async () => {
    if (starting) return;
    setErrorMessage("");
    clearDemoNotice();
    setStarting(true);
    try {
      await startDemo();
      navigate("/demo/dashboard", { replace: true });
    } catch (err) {
      setErrorMessage(
        err?.message || "Unable to start a demo session right now. Please try again."
      );
    } finally {
      setStarting(false);
    }
  };

  const noticeClassName =
    demoNoticeTone === "warning"
      ? "mp-demo-notice mp-demo-notice-warning"
      : demoNoticeTone === "danger"
        ? "mp-demo-notice mp-demo-notice-danger"
        : "mp-demo-notice";

  return (
    <div className="mp-demo-entry-page">
      <header className="mp-demo-entry-bar">
        <Link to="/" className="mp-demo-entry-brand" aria-label="MarketPulse home">
          <MarketPulseMark size={22} />
          <span>MarketPulse</span>
        </Link>

        <div className="mp-header-actions">
          <Link to="/" className="mp-btn mp-btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to website</span>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mp-demo-entry-main">
        <section className="mp-demo-entry-card" aria-labelledby="demo-entry-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span className="mp-demo-pill">
              <Eye size={12} strokeWidth={2} aria-hidden="true" />
              <span>Fictional Demo Environment</span>
            </span>
            <span className="mp-demo-readonly-tag">
              <Lock size={12} strokeWidth={2} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <h1 id="demo-entry-heading" className="mp-demo-entry-title">
              Explore MarketPulse Demo Workspace
            </h1>
            <p className="mp-demo-entry-desc">
              Launch a passwordless, read-only session backed by an isolated fictional jewellery ERP
              dataset. Inspect executive analytics, companies, contacts, leads, campaigns, website
              activities, and enquiries without touching production data.
            </p>
          </div>

          {demoNotice && !errorMessage && (
            <div className={noticeClassName} role="status">
              <AlertCircle size={16} strokeWidth={1.85} aria-hidden="true" />
              <span>{demoNotice}</span>
            </div>
          )}

          {errorMessage && <ErrorState title="Could not start demo" message={errorMessage} />}

          {!statusLoading && !demoAvailable && !errorMessage && (
            <div className="mp-demo-notice mp-demo-notice-danger" role="status">
              <AlertCircle size={16} strokeWidth={1.85} aria-hidden="true" />
              <span>
                {demoStatus?.enabled === false
                  ? "Demo access is currently disabled in this environment."
                  : "The demo service is temporarily unavailable. Please try again later."}
              </span>
            </div>
          )}

          <ul className="mp-demo-feature-list" aria-label="Demo workspace guarantees">
            <li className="mp-demo-feature-item">
              <Database size={16} className="mp-demo-feature-icon" aria-hidden="true" />
              <span>Isolated fictional database separate from production</span>
            </li>
            <li className="mp-demo-feature-item">
              <Lock size={16} className="mp-demo-feature-icon" aria-hidden="true" />
              <span>Strict read-only access with mutations disabled</span>
            </li>
            <li className="mp-demo-feature-item">
              <BarChart3 size={16} className="mp-demo-feature-icon" aria-hidden="true" />
              <span>Live KPIs, intent scores, campaigns &amp; enquiries</span>
            </li>
            <li className="mp-demo-feature-item">
              <ShieldCheck size={16} className="mp-demo-feature-icon" aria-hidden="true" />
              <span>
                HTTP-only session cookie
                {demoStatus?.sessionTtlMinutes
                  ? ` · ${demoStatus.sessionTtlMinutes}-minute session`
                  : ""}
              </span>
            </li>
          </ul>

          <div className="mp-demo-entry-actions">
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              style={{ height: "2.75rem", paddingInline: "1.25rem", fontWeight: 600 }}
              onClick={handleStartDemo}
              disabled={statusLoading || !demoAvailable || starting}
            >
              {starting ? (
                <>
                  <Loader2 size={16} className="mp-login-spinner" aria-hidden="true" />
                  <span>Starting Demo Session...</span>
                </>
              ) : statusLoading ? (
                <>
                  <Loader2 size={16} className="mp-login-spinner" aria-hidden="true" />
                  <span>Checking Availability...</span>
                </>
              ) : (
                <>
                  <span>Continue as Demo User</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>

            <Link to="/login" className="mp-btn" style={{ height: "2.75rem" }}>
              Sign in with work account
            </Link>
          </div>

          <div className="mp-demo-entry-footer">
            <span>All names, emails, deals, and metrics shown in demo mode are fictional.</span>
            <span>No password required</span>
          </div>
        </section>
      </main>
    </div>
  );
}
