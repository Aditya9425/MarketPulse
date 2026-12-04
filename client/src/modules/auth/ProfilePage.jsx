import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { ROLE_LABELS } from "../../utils/roles.js";
import { changePassword } from "./auth.service.js";

export function ProfilePage() {
  const { user, restoreSession } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!currentPassword || newPassword.length < 10) {
      setErrorMessage("Enter your current password and a new password of at least 10 characters.");
      return;
    }

    setSubmitting(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setSuccessMessage("Password updated. Redirecting to sign in...");
      await restoreSession();
      navigate("/login", { replace: true });
    } catch (error) {
      setErrorMessage(error?.message || "Failed to update password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mp-stack">
      <section className="mp-card" aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="mp-page-title">
          Profile &amp; Security
        </h2>
        <dl className="mp-detail-grid">
          <div>
            <dt className="text-secondary">Name</dt>
            <dd>
              {user?.firstName} {user?.lastName}
            </dd>
          </div>
          <div>
            <dt className="text-secondary">Email</dt>
            <dd>{user?.email}</dd>
          </div>
          <div>
            <dt className="text-secondary">Role</dt>
            <dd>{ROLE_LABELS[user?.role] || user?.role}</dd>
          </div>
          <div>
            <dt className="text-secondary">Status</dt>
            <dd>{user?.isActive ? "Active" : "Inactive"}</dd>
          </div>
        </dl>
      </section>

      <section className="mp-card" aria-labelledby="change-password-heading">
        <h3 id="change-password-heading" className="mp-section-title">
          Change Password
        </h3>
        <p className="text-secondary mp-subtitle">
          Changing your password revokes all active sessions and requires signing in again.
        </p>

        {errorMessage && (
          <div className="mp-form-alert">
            <ErrorState message={errorMessage} />
          </div>
        )}
        {successMessage && (
          <div className="mp-state-box" role="status">
            <span>{successMessage}</span>
          </div>
        )}

        <form className="mp-form" onSubmit={handlePasswordChange} noValidate>
          <div className="mp-field">
            <label htmlFor="current-password" className="mp-label">
              Current Password
            </label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              className="mp-input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>

          <div className="mp-field">
            <label htmlFor="new-password" className="mp-label">
              New Password (min 10 chars, upper, lower, number)
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              className="mp-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="mp-btn mp-btn-primary" disabled={submitting}>
            {submitting ? "Updating..." : "Update Password"}
          </button>
        </form>
      </section>
    </div>
  );
}
