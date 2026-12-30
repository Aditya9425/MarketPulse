import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Play,
  ShieldCheck
} from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { ThemeToggle } from "../../components/common/ThemeToggle.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { useOptionalDemoAuth } from "../../hooks/useDemoAuth.js";
import { MarketPulseMark } from "../marketing/components/MarketPulseMark.jsx";
import "../demo/demo.css";
import "./login.css";

export function LoginPage() {
  const { isAuthenticated, isLoading, login, sessionNotice, clearSessionNotice } = useAuth();
  const demoAuth = useOptionalDemoAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [startingDemo, setStartingDemo] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const fromPath = location.state?.from?.pathname || "/dashboard";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    clearSessionNotice?.();

    if (!email.trim() || !password) {
      setErrorMessage("Please enter both your email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      const authenticatedUser = await login({ email: email.trim(), password });
      if (authenticatedUser?.mustChangePassword) {
        navigate("/force-password-change", { replace: true });
      } else {
        navigate(fromPath, { replace: true });
      }
    } catch (error) {
      setErrorMessage(error?.message || "Sign in failed. Please verify your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueAsDemo = async () => {
    if (!demoAuth || startingDemo || submitting) return;
    setErrorMessage("");
    clearSessionNotice?.();
    setStartingDemo(true);
    try {
      await demoAuth.startDemo();
      navigate("/demo/dashboard", { replace: true });
    } catch (error) {
      setErrorMessage(
        error?.message || "Demo access is currently unavailable. Please try again later."
      );
    } finally {
      setStartingDemo(false);
    }
  };

  return (
    <div className="mp-login-page">
      <aside className="mp-login-showcase" aria-label="MarketPulse overview">
        <div className="mp-login-arcs" aria-hidden="true">
          <div className="mp-login-arc mp-login-arc-top" />
          <div className="mp-login-arc mp-login-arc-bottom" />
        </div>

        <div className="mp-login-showcase-top">
          <Link to="/" className="mp-login-brand" aria-label="MarketPulse home">
            <MarketPulseMark size={26} />
            <div className="mp-login-brand-text">
              <h1 className="mp-login-brand-title">MarketPulse</h1>
              <p className="mp-login-brand-subtitle">B2B Sales &amp; Marketing Intelligence</p>
            </div>
          </Link>

          <span className="mp-login-category-pill">
            <BarChart3 size={14} strokeWidth={1.9} aria-hidden="true" />
            <span>The Revenue Intelligence Platform</span>
          </span>

          <p className="mp-login-headline">Turn Business Signals into Real Opportunities.</p>

          <p className="mp-login-copy">
            Unify customer relationships, website engagement, deterministic intent scoring, sales
            intelligence and marketing performance in one connected platform.
          </p>
        </div>

        <div className="mp-login-device-wrap" aria-hidden="true">
          <div className="mp-login-laptop-lid">
            <div className="mp-login-laptop-notch" />
            <div className="mp-login-screen">
              <img
                src="/marketing/dashboard-dark.webp"
                alt=""
                width={1600}
                height={1000}
                fetchPriority="high"
                className="mp-login-screen-img"
              />
            </div>
          </div>
          <div className="mp-login-laptop-base" />
          <div className="mp-login-plinth" />
        </div>
      </aside>

      <main className="mp-login-panel">
        <header className="mp-login-panel-bar">
          <Link to="/" className="mp-login-mobile-brand" aria-label="MarketPulse home">
            <MarketPulseMark size={20} />
            <span>MarketPulse</span>
          </Link>
          <Link to="/" className="mp-login-back-link">
            <ArrowLeft size={15} strokeWidth={1.85} aria-hidden="true" />
            <span className="mp-login-back-label">Back to website</span>
          </Link>
          <ThemeToggle />
        </header>

        <div className="mp-login-form-stage">
          <section className="mp-login-card" aria-labelledby="login-heading">
            <h2 id="login-heading" className="mp-login-title">
              Sign in to MarketPulse
            </h2>
            <p className="mp-login-subtitle">
              Invitation-only access for authorised jewellery ERP sales and marketing teams.
            </p>

            {sessionNotice && !errorMessage && (
              <div className="mp-state-box mp-login-alert" role="status">
                <span>{sessionNotice}</span>
              </div>
            )}

            {errorMessage && (
              <div className="mp-login-alert">
                <ErrorState message={errorMessage} />
              </div>
            )}

            <form className="mp-login-form" onSubmit={handleSubmit} noValidate>
              <div className="mp-login-field">
                <label htmlFor="login-email" className="mp-login-label">
                  Work Email
                </label>
                <div className="mp-login-input-wrap">
                  <Mail
                    size={17}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className="mp-login-input-icon"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    className="mp-login-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    required
                  />
                </div>
              </div>

              <div className="mp-login-field">
                <label htmlFor="login-password" className="mp-login-label">
                  Password
                </label>
                <div className="mp-login-input-wrap">
                  <Lock
                    size={17}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className="mp-login-input-icon"
                  />
                  <input
                    id="login-password"
                    type={passwordVisible ? "text" : "password"}
                    autoComplete="current-password"
                    className="mp-login-input mp-login-input-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    className="mp-login-pw-toggle"
                    onClick={() => setPasswordVisible((prev) => !prev)}
                    aria-label={passwordVisible ? "Hide characters" : "Reveal characters"}
                    aria-controls="login-password"
                    aria-pressed={passwordVisible}
                  >
                    {passwordVisible ? (
                      <EyeOff size={17} strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <Eye size={17} strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button type="submit" className="mp-login-submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2
                      size={17}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="mp-login-spinner"
                    />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign in</span>
                    <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            {demoAuth && (
              <>
                <div className="mp-demo-login-divider" aria-hidden="true">
                  <span>or</span>
                </div>
                <button
                  type="button"
                  className="mp-demo-login-btn"
                  onClick={handleContinueAsDemo}
                  disabled={submitting || startingDemo}
                >
                  {startingDemo ? (
                    <>
                      <Loader2
                        size={16}
                        strokeWidth={2}
                        aria-hidden="true"
                        className="mp-login-spinner"
                      />
                      <span>Starting demo...</span>
                    </>
                  ) : (
                    <>
                      <Play size={15} strokeWidth={2} aria-hidden="true" />
                      <span>Continue as Demo User</span>
                    </>
                  )}
                </button>
                <p className="mp-demo-login-hint">
                  Read-only workspace backed by isolated fictional jewellery ERP data.
                </p>
              </>
            )}

            <div className="mp-login-card-footer">
              <ShieldCheck size={15} strokeWidth={1.85} aria-hidden="true" />
              <span>Secure access &middot; Role-based &middot; Audited</span>
            </div>
          </section>
        </div>

        <div className="mp-login-panel-spacer" aria-hidden="true" />
      </main>
    </div>
  );
}
