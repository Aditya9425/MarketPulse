import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { PasswordField } from "../../components/common/PasswordField.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { changePassword } from "./auth.service.js";

export function ForcePasswordChangePage() {
  const { user, logout, restoreSession } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (user && !user.mustChangePassword) {
    return <Navigate to="/dashboard" replace />;
  }

  const mismatchError =
    confirmPassword && newPassword !== confirmPassword
      ? "New password and confirm password do not match."
      : "";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");

    if (!currentPassword || newPassword.length < 10) {
      setErrorMessage(
        "Enter your temporary password and a new password of at least 10 characters."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("New password and confirm password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await changePassword({ currentPassword, newPassword });
      await restoreSession();
      navigate("/login", { replace: true });
    } catch (error) {
      setErrorMessage(error?.message || "Unable to update password.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <section className="mp-card" aria-labelledby="force-password-heading">
      <h2 id="force-password-heading" className="mp-page-title">
        Password Change Required
      </h2>
      <p className="text-secondary mp-subtitle">
        Your password was reset by an administrator. Enter your temporary password and choose a new
        password to continue.
      </p>

      {errorMessage && (
        <div className="mp-form-alert">
          <ErrorState message={errorMessage} />
        </div>
      )}

      <form className="mp-form" onSubmit={handleSubmit} noValidate>
        <PasswordField
          id="force-current-password"
          label="Temporary / Current Password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          required
        />

        <PasswordField
          id="force-new-password"
          label="New Password (min 10 chars, upper, lower, number)"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />

        <PasswordField
          id="force-confirm-password"
          label="Confirm New Password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={mismatchError}
          required
        />

        <button
          type="submit"
          className="mp-btn mp-btn-primary mp-btn-full"
          disabled={submitting || Boolean(mismatchError)}
        >
          {submitting ? "Updating password..." : "Set New Password"}
        </button>

        <button type="button" className="mp-btn mp-btn-full" onClick={handleLogout}>
          Sign out
        </button>
      </form>
    </section>
  );
}
