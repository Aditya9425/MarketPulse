import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { useAuth } from "../../hooks/useAuth.js";

export function LoginPage() {
  const { isAuthenticated, isLoading, login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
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

  return (
    <section className="mp-card" aria-labelledby="login-heading">
      <h2 id="login-heading" className="mp-page-title">
        Sign in to MarketPulse
      </h2>
      <p className="text-secondary mp-subtitle">
        Invitation-only access for authorised jewellery ERP sales and marketing teams.
      </p>

      {sessionNotice && !errorMessage && (
        <div className="mp-state-box mp-form-alert" role="status">
          <span>{sessionNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div className="mp-form-alert">
          <ErrorState message={errorMessage} />
        </div>
      )}

      <form className="mp-form" onSubmit={handleSubmit} noValidate>
        <div className="mp-field">
          <label htmlFor="login-email" className="mp-label">
            Work Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            className="mp-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            required
          />
        </div>

        <div className="mp-field">
          <label htmlFor="login-password" className="mp-label">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            className="mp-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            required
          />
        </div>

        <button type="submit" className="mp-btn mp-btn-primary mp-btn-full" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </section>
  );
}
