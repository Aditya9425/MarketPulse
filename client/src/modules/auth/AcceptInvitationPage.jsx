import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { ROLE_LABELS } from "../../utils/roles.js";
import { verifyInvitation } from "./auth.service.js";

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const navigate = useNavigate();
  const { acceptInvitation } = useAuth();

  const [invitation, setInvitation] = useState(null);
  const [verifying, setVerifying] = useState(true);
  const [verifyError, setVerifyError] = useState("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function checkToken() {
      if (!token) {
        setVerifyError("No invitation token was provided.");
        setVerifying(false);
        return;
      }
      try {
        const data = await verifyInvitation(token);
        if (active) {
          setInvitation(data);
        }
      } catch (error) {
        if (active) {
          setVerifyError(error?.message || "This invitation link is invalid or has expired.");
        }
      } finally {
        if (active) {
          setVerifying(false);
        }
      }
    }
    checkToken();
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError("");
    if (!firstName.trim() || !lastName.trim() || password.length < 10) {
      setSubmitError(
        "Please provide your first name, last name, and a password of at least 10 characters."
      );
      return;
    }

    setSubmitting(true);
    try {
      await acceptInvitation({
        token,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        password
      });
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setSubmitError(error?.message || "Unable to activate your account.");
    } finally {
      setSubmitting(false);
    }
  };

  if (verifying) {
    return <LoadingState message="Validating your invitation..." />;
  }

  if (verifyError) {
    return (
      <section className="mp-card" aria-labelledby="invite-error-heading">
        <h2 id="invite-error-heading" className="mp-page-title">
          Invitation Unavailable
        </h2>
        <ErrorState message={verifyError} />
        <p style={{ marginTop: "1rem", marginBottom: 0 }}>
          <Link to="/login">Return to Sign in</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="mp-card" aria-labelledby="accept-invite-heading">
      <h2 id="accept-invite-heading" className="mp-page-title">
        Activate Your Account
      </h2>
      <p className="text-secondary mp-subtitle">
        Invited as <strong>{ROLE_LABELS[invitation.role] || invitation.role}</strong> for{" "}
        <strong>{invitation.email}</strong>.
      </p>

      {submitError && (
        <div className="mp-form-alert">
          <ErrorState message={submitError} />
        </div>
      )}

      <form className="mp-form" onSubmit={handleSubmit} noValidate>
        <div className="mp-field">
          <label htmlFor="invite-first-name" className="mp-label">
            First Name
          </label>
          <input
            id="invite-first-name"
            type="text"
            className="mp-input"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
          />
        </div>

        <div className="mp-field">
          <label htmlFor="invite-last-name" className="mp-label">
            Last Name
          </label>
          <input
            id="invite-last-name"
            type="text"
            className="mp-input"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
          />
        </div>

        <div className="mp-field">
          <label htmlFor="invite-password" className="mp-label">
            Password (min 10 chars, upper, lower, number)
          </label>
          <input
            id="invite-password"
            type="password"
            autoComplete="new-password"
            className="mp-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit" className="mp-btn mp-btn-primary mp-btn-full" disabled={submitting}>
          {submitting ? "Activating account..." : "Activate Account"}
        </button>
      </form>
    </section>
  );
}
