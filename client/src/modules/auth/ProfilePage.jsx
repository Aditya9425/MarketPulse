import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Calendar,
  CheckCircle2,
  Circle,
  ExternalLink,
  Info,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Monitor,
  RefreshCw,
  Shield
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { PasswordField } from "../../components/common/PasswordField.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { CAPABILITIES, ROLE_LABELS } from "../../utils/roles.js";
import { listAuditLogs } from "../audit/audit.service.js";
import { changePassword } from "./auth.service.js";
import {
  SECURITY_ACTIVITY_ACTIONS,
  evaluatePasswordPolicy,
  formatDateTime,
  getRoleDescription,
  getUserInitials,
  isAuditEntryForUser,
  mapSecurityEvent
} from "./profileUtils.js";

const MAX_VISIBLE_SECURITY_EVENTS = 4;

export function ProfilePage() {
  const { user, restoreSession } = useAuth();
  const { can } = usePermissions();
  const navigate = useNavigate();

  const canViewAuditLogs = can(CAPABILITIES.VIEW_AUDIT_LOGS);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [securityEvents, setSecurityEvents] = useState([]);
  const [lastPasswordChange, setLastPasswordChange] = useState(null);
  const [passwordChangeLookupDone, setPasswordChangeLookupDone] = useState(false);

  const passwordPolicy = useMemo(() => evaluatePasswordPolicy(newPassword), [newPassword]);

  const mismatchError =
    confirmPassword && newPassword !== confirmPassword
      ? "New password and confirm password do not match."
      : "";

  const loadSecurityData = useCallback(async () => {
    if (!canViewAuditLogs || !user) {
      setSecurityEvents([]);
      setLastPasswordChange(null);
      setActivityError("");
      setActivityLoading(false);
      setPasswordChangeLookupDone(false);
      return;
    }

    setActivityLoading(true);
    setActivityError("");
    setPasswordChangeLookupDone(false);

    try {
      const [recentResult, passwordResult] = await Promise.allSettled([
        listAuditLogs({ limit: 50 }),
        listAuditLogs({ action: "PASSWORD_CHANGED", limit: 20 })
      ]);

      if (recentResult.status === "fulfilled") {
        const logs = recentResult.value?.auditLogs || [];
        const events = logs
          .filter(
            (entry) =>
              SECURITY_ACTIVITY_ACTIONS.has(entry.action) && isAuditEntryForUser(entry, user)
          )
          .map(mapSecurityEvent)
          .filter(Boolean)
          .slice(0, MAX_VISIBLE_SECURITY_EVENTS);
        setSecurityEvents(events);
      } else {
        setSecurityEvents([]);
        setActivityError(
          recentResult.reason?.message || "Unable to load security activity right now."
        );
      }

      if (passwordResult.status === "fulfilled") {
        const passwordLogs = passwordResult.value?.auditLogs || [];
        const latestForUser = passwordLogs.find((entry) => isAuditEntryForUser(entry, user));
        setLastPasswordChange(latestForUser?.timestamp || null);
      } else {
        setLastPasswordChange(null);
      }
      setPasswordChangeLookupDone(true);
    } finally {
      setActivityLoading(false);
    }
  }, [canViewAuditLogs, user]);

  useEffect(() => {
    let active = true;

    const run = async () => {
      if (!canViewAuditLogs || !user) {
        if (active) {
          setSecurityEvents([]);
          setLastPasswordChange(null);
          setActivityError("");
          setActivityLoading(false);
          setPasswordChangeLookupDone(false);
        }
        return;
      }

      if (active) {
        setActivityLoading(true);
        setActivityError("");
        setPasswordChangeLookupDone(false);
      }

      const [recentResult, passwordResult] = await Promise.allSettled([
        listAuditLogs({ limit: 50 }),
        listAuditLogs({ action: "PASSWORD_CHANGED", limit: 20 })
      ]);

      if (!active) return;

      if (recentResult.status === "fulfilled") {
        const logs = recentResult.value?.auditLogs || [];
        const events = logs
          .filter(
            (entry) =>
              SECURITY_ACTIVITY_ACTIONS.has(entry.action) && isAuditEntryForUser(entry, user)
          )
          .map(mapSecurityEvent)
          .filter(Boolean)
          .slice(0, MAX_VISIBLE_SECURITY_EVENTS);
        setSecurityEvents(events);
      } else {
        setSecurityEvents([]);
        setActivityError(
          recentResult.reason?.message || "Unable to load security activity right now."
        );
      }

      if (passwordResult.status === "fulfilled") {
        const passwordLogs = passwordResult.value?.auditLogs || [];
        const latestForUser = passwordLogs.find((entry) => isAuditEntryForUser(entry, user));
        setLastPasswordChange(latestForUser?.timestamp || null);
      } else {
        setLastPasswordChange(null);
      }

      setPasswordChangeLookupDone(true);
      setActivityLoading(false);
    };

    run();
    return () => {
      active = false;
    };
  }, [canViewAuditLogs, user]);

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!currentPassword || newPassword.length < 10) {
      setErrorMessage("Enter your current password and a new password of at least 10 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("New password and confirm password do not match.");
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

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() || "—";
  const roleLabel = ROLE_LABELS[user?.role] || user?.role || "—";
  const roleDescription = getRoleDescription(user?.role);
  const lastLoginDisplay = formatDateTime(user?.lastLoginAt) || "—";

  let lastPasswordDisplay = "Not available for your role";
  if (canViewAuditLogs) {
    if (activityLoading) {
      lastPasswordDisplay = "Loading...";
    } else if (lastPasswordChange) {
      lastPasswordDisplay = formatDateTime(lastPasswordChange) || "—";
    } else if (activityError) {
      lastPasswordDisplay = "Unavailable";
    } else if (passwordChangeLookupDone) {
      lastPasswordDisplay = "No password change recorded";
    } else {
      lastPasswordDisplay = "—";
    }
  }

  return (
    <div className="mp-profile-page">
      <header className="mp-profile-header">
        <h2 id="profile-heading" className="mp-profile-title">
          Profile &amp; Security
        </h2>
        <p className="mp-profile-subtitle">
          Manage your account security, active sessions and security activity.
        </p>
      </header>

      <section className="mp-profile-overview" aria-labelledby="profile-heading">
        <div className="mp-profile-identity">
          <div className="mp-profile-avatar" aria-hidden="true">
            {getUserInitials(user)}
          </div>
          <div className="mp-profile-identity-meta">
            <h3 className="mp-profile-name">{fullName}</h3>
            <p className="mp-profile-role-desc">{roleDescription}</p>
            <span
              className={`mp-profile-status-pill${
                user?.isActive ? " mp-profile-status-active" : " mp-profile-status-inactive"
              }`}
            >
              <span className="mp-profile-status-dot" aria-hidden="true" />
              <span>{user?.isActive ? "Active" : "Inactive"}</span>
            </span>
          </div>
        </div>

        <dl className="mp-profile-meta-list">
          <div className="mp-profile-meta-item">
            <Mail
              size={16}
              strokeWidth={1.75}
              className="mp-profile-meta-icon"
              aria-hidden="true"
            />
            <div className="mp-profile-meta-text">
              <dt>Email</dt>
              <dd>{user?.email || "—"}</dd>
            </div>
          </div>

          <div className="mp-profile-meta-item">
            <Layers
              size={16}
              strokeWidth={1.75}
              className="mp-profile-meta-icon"
              aria-hidden="true"
            />
            <div className="mp-profile-meta-text">
              <dt>Role</dt>
              <dd>{roleLabel}</dd>
            </div>
          </div>

          <div className="mp-profile-meta-item">
            <Calendar
              size={16}
              strokeWidth={1.75}
              className="mp-profile-meta-icon"
              aria-hidden="true"
            />
            <div className="mp-profile-meta-text">
              <dt>Last Sign-In</dt>
              <dd>{lastLoginDisplay}</dd>
            </div>
          </div>
        </dl>
      </section>

      <div className="mp-profile-grid">
        <div className="mp-profile-col">
          <section className="mp-profile-card" aria-labelledby="change-password-heading">
            <div className="mp-profile-card-header">
              <div className="mp-profile-icon-box" aria-hidden="true">
                <Lock size={19} strokeWidth={1.75} />
              </div>
              <div className="mp-profile-card-header-text">
                <h3 id="change-password-heading" className="mp-profile-card-title">
                  Change Password
                </h3>
                <p className="mp-profile-card-subtitle">
                  Update your password to keep your account secure.
                </p>
              </div>
            </div>

            {errorMessage && (
              <div className="mp-form-alert">
                <ErrorState message={errorMessage} />
              </div>
            )}
            {successMessage && (
              <div className="mp-state-box mp-form-alert mp-profile-success-box" role="status">
                <span>{successMessage}</span>
              </div>
            )}

            <form className="mp-profile-form" onSubmit={handlePasswordChange} noValidate>
              <PasswordField
                id="current-password"
                label="Current Password"
                autoComplete="current-password"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />

              <div className="mp-profile-new-password-block">
                <PasswordField
                  id="new-password"
                  label="New Password"
                  autoComplete="new-password"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />

                <div className="mp-profile-strength-row">
                  <div
                    className={`mp-profile-strength-bars mp-profile-strength-${passwordPolicy.tone}`}
                    role="img"
                    aria-label={`Password strength: ${passwordPolicy.label}`}
                  >
                    {[1, 2, 3, 4].map((segment) => (
                      <span
                        key={segment}
                        className={`mp-profile-strength-segment${
                          passwordPolicy.score >= segment ? " is-active" : ""
                        }`}
                      />
                    ))}
                  </div>
                  <span className="mp-profile-strength-label">
                    Password strength: <strong>{passwordPolicy.label}</strong>
                  </span>
                </div>

                <ul className="mp-profile-requirements" aria-label="Password requirements">
                  {passwordPolicy.requirements.map((req) => (
                    <li
                      key={req.id}
                      className={`mp-profile-requirement${req.met ? " is-met" : ""}`}
                    >
                      {req.met ? (
                        <CheckCircle2 size={15} strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <Circle size={15} strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{req.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <PasswordField
                id="confirm-new-password"
                label="Confirm New Password"
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={mismatchError}
                required
              />

              <button
                type="submit"
                className="mp-btn mp-btn-primary mp-btn-full mp-profile-submit-btn"
                disabled={submitting || Boolean(mismatchError)}
              >
                <Lock size={16} strokeWidth={1.9} aria-hidden="true" />
                <span>{submitting ? "Updating..." : "Update Password"}</span>
              </button>

              <p className="mp-profile-info-note">
                <Info size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Changing your password revokes all active sessions and requires signing in again.
                </span>
              </p>
            </form>
          </section>

          <section
            className="mp-profile-card mp-profile-compact-card"
            aria-labelledby="last-password-heading"
          >
            <div className="mp-profile-icon-box" aria-hidden="true">
              <KeyRound size={18} strokeWidth={1.75} />
            </div>
            <div className="mp-profile-compact-text">
              <h3 id="last-password-heading" className="mp-profile-compact-label">
                Last Password Change
              </h3>
              <p className="mp-profile-compact-value">{lastPasswordDisplay}</p>
            </div>
          </section>
        </div>

        <div className="mp-profile-col">
          <section className="mp-profile-card" aria-labelledby="active-sessions-heading">
            <div className="mp-profile-card-header">
              <div className="mp-profile-icon-box" aria-hidden="true">
                <Monitor size={19} strokeWidth={1.75} />
              </div>
              <div className="mp-profile-card-header-text">
                <h3 id="active-sessions-heading" className="mp-profile-card-title">
                  Active Sessions
                </h3>
                <p className="mp-profile-card-subtitle">
                  Devices and browsers currently signed in to your account.
                </p>
              </div>
            </div>

            <div className="mp-profile-empty-panel" role="status">
              <div className="mp-profile-empty-icon" aria-hidden="true">
                <Shield size={18} strokeWidth={1.75} />
              </div>
              <div className="mp-profile-empty-copy">
                <p className="mp-profile-empty-title">Session listing is not available yet</p>
                <p className="mp-profile-empty-desc">
                  Individual device details, location tracking, and session revocation are not
                  currently exposed by the backend API.
                </p>
              </div>
            </div>

            <p className="mp-profile-card-footnote">
              To end all active sessions across devices, update your password.
            </p>
          </section>

          <section className="mp-profile-card" aria-labelledby="security-activity-heading">
            <div className="mp-profile-card-header">
              <div className="mp-profile-icon-box" aria-hidden="true">
                <Activity size={19} strokeWidth={1.75} />
              </div>
              <div className="mp-profile-card-header-text">
                <h3 id="security-activity-heading" className="mp-profile-card-title">
                  Security Activity
                </h3>
                <p className="mp-profile-card-subtitle">
                  Recent security events related to your account.
                </p>
              </div>
            </div>

            {!canViewAuditLogs && (
              <div className="mp-profile-empty-panel" role="status">
                <div className="mp-profile-empty-icon" aria-hidden="true">
                  <Activity size={18} strokeWidth={1.75} />
                </div>
                <div className="mp-profile-empty-copy">
                  <p className="mp-profile-empty-title">Security activity is restricted</p>
                  <p className="mp-profile-empty-desc">
                    Detailed security event history is currently accessible only to administrators.
                  </p>
                </div>
              </div>
            )}

            {canViewAuditLogs && activityLoading && (
              <div
                className="mp-profile-timeline-skeleton"
                aria-busy="true"
                aria-label="Loading security activity"
              >
                {[1, 2, 3].map((row) => (
                  <div key={row} className="mp-profile-skeleton-row">
                    <span className="mp-skeleton-box mp-profile-skeleton-dot" />
                    <div className="mp-profile-skeleton-lines">
                      <span className="mp-skeleton-box mp-profile-skeleton-line-lg" />
                      <span className="mp-skeleton-box mp-profile-skeleton-line-sm" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {canViewAuditLogs && !activityLoading && activityError && (
              <div className="mp-profile-empty-panel" role="status">
                <div className="mp-profile-empty-copy">
                  <p className="mp-profile-empty-title">Unable to load security activity</p>
                  <p className="mp-profile-empty-desc">{activityError}</p>
                  <button
                    type="button"
                    className="mp-btn mp-btn-sm mp-profile-retry-btn"
                    onClick={loadSecurityData}
                  >
                    <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              </div>
            )}

            {canViewAuditLogs &&
              !activityLoading &&
              !activityError &&
              securityEvents.length === 0 && (
                <div className="mp-profile-empty-panel" role="status">
                  <div className="mp-profile-empty-copy">
                    <p className="mp-profile-empty-title">No recent security events</p>
                    <p className="mp-profile-empty-desc">
                      No security-related activity for your account was found in the latest audit
                      logs.
                    </p>
                  </div>
                </div>
              )}

            {canViewAuditLogs &&
              !activityLoading &&
              !activityError &&
              securityEvents.length > 0 && (
                <ol className="mp-profile-timeline" aria-label="Recent security events">
                  {securityEvents.map((event) => (
                    <li key={event.id} className="mp-profile-timeline-item">
                      <span
                        className={`mp-profile-timeline-dot mp-profile-dot-${event.tone}`}
                        aria-hidden="true"
                      />
                      <div className="mp-profile-timeline-content">
                        <div className="mp-profile-timeline-top">
                          <span className="mp-profile-timeline-title">{event.title}</span>
                          <time className="mp-profile-timeline-time" dateTime={event.rawTimestamp}>
                            {event.timestamp}
                          </time>
                        </div>
                        <p className="mp-profile-timeline-desc">{event.description}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}

            {canViewAuditLogs && (
              <Link to="/audit-logs" className="mp-profile-outline-action">
                <span>View All Activity</span>
                <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
