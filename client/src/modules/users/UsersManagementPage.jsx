import { useCallback, useEffect, useState } from "react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { ROLES, ROLE_LABELS } from "../../utils/roles.js";
import { createInvitation, listInvitations, revokeInvitation } from "../auth/auth.service.js";
import { listUsers, updateUserRole, updateUserStatus } from "./users.service.js";

export function UsersManagementPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState(ROLES.SALES_REPRESENTATIVE);
  const [inviteManagerId, setInviteManagerId] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [generatedInviteLink, setGeneratedInviteLink] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [usersResult, invitationsResult] = await Promise.all([
        listUsers({ limit: 100 }),
        listInvitations()
      ]);
      setUsers(usersResult.users);
      setInvitations(invitationsResult);
    } catch (err) {
      setError(err?.message || "Failed to load user management data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const salesManagers = users.filter((u) => u.role === ROLES.SALES_MANAGER && u.isActive);

  const handleInvite = async (event) => {
    event.preventDefault();
    setInviteError("");
    setGeneratedInviteLink("");
    setCopiedLink(false);

    if (!inviteEmail.trim()) {
      setInviteError("Please enter an email address.");
      return;
    }

    setInviteBusy(true);
    try {
      const payload = {
        email: inviteEmail.trim(),
        role: inviteRole,
        managerId:
          inviteRole === ROLES.SALES_REPRESENTATIVE && inviteManagerId ? inviteManagerId : null
      };
      const result = await createInvitation(payload);
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      setGeneratedInviteLink(`${origin}/accept-invitation?token=${result.inviteToken}`);
      setInviteEmail("");
      setInviteManagerId("");
      await loadData();
    } catch (err) {
      setInviteError(err?.message || "Failed to create invitation.");
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!generatedInviteLink || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(generatedInviteLink);
      setCopiedLink(true);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleRoleChange = async (targetUser, nextRole) => {
    setError("");
    try {
      await updateUserRole(targetUser._id, {
        role: nextRole,
        managerId:
          nextRole === ROLES.SALES_REPRESENTATIVE
            ? targetUser.managerId?._id || targetUser.managerId || null
            : null
      });
      await loadData();
    } catch (err) {
      setError(err?.message || "Failed to update user role.");
    }
  };

  const handleManagerChange = async (targetUser, nextManagerId) => {
    setError("");
    try {
      await updateUserRole(targetUser._id, {
        role: targetUser.role,
        managerId: nextManagerId || null
      });
      await loadData();
    } catch (err) {
      setError(err?.message || "Failed to update reporting manager.");
    }
  };

  const handleToggleStatus = async (targetUser) => {
    setError("");
    try {
      await updateUserStatus(targetUser._id, !targetUser.isActive);
      await loadData();
    } catch (err) {
      setError(err?.message || "Failed to update user status.");
    }
  };

  const handleRevokeInvitation = async (invitationId) => {
    setError("");
    try {
      await revokeInvitation(invitationId);
      await loadData();
    } catch (err) {
      setError(err?.message || "Failed to revoke invitation.");
    }
  };

  if (loading) {
    return <LoadingState message="Loading users and invitations..." />;
  }

  return (
    <div className="mp-stack">
      <section className="mp-card" aria-labelledby="invite-user-heading">
        <h2 id="invite-user-heading" className="mp-page-title">
          Invite Team Member
        </h2>
        <p className="text-secondary mp-subtitle">
          Generate a single-use, expiring invitation link. Raw tokens are shown only once.
        </p>

        {inviteError && (
          <div className="mp-form-alert">
            <ErrorState message={inviteError} />
          </div>
        )}

        {generatedInviteLink && (
          <div className="mp-state-box" role="status">
            <strong>Shareable Invitation Link (shown once):</strong>
            <code className="mp-code-block">{generatedInviteLink}</code>
            <button type="button" className="mp-btn" onClick={handleCopyInvite}>
              {copiedLink ? "Copied link" : "Copy invitation link"}
            </button>
          </div>
        )}

        <form className="mp-form-inline" onSubmit={handleInvite} noValidate>
          <div className="mp-field">
            <label htmlFor="invite-email" className="mp-label">
              Email
            </label>
            <input
              id="invite-email"
              type="email"
              className="mp-input"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              required
            />
          </div>

          <div className="mp-field">
            <label htmlFor="invite-role" className="mp-label">
              Role
            </label>
            <select
              id="invite-role"
              className="mp-input"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
            >
              {Object.values(ROLES).map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </div>

          {inviteRole === ROLES.SALES_REPRESENTATIVE && (
            <div className="mp-field">
              <label htmlFor="invite-manager" className="mp-label">
                Reporting Manager (optional)
              </label>
              <select
                id="invite-manager"
                className="mp-input"
                value={inviteManagerId}
                onChange={(e) => setInviteManagerId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {salesManagers.map((mgr) => (
                  <option key={mgr._id} value={mgr._id}>
                    {mgr.firstName} {mgr.lastName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button type="submit" className="mp-btn mp-btn-primary" disabled={inviteBusy}>
            {inviteBusy ? "Creating..." : "Create Invitation"}
          </button>
        </form>
      </section>

      {error && <ErrorState message={error} onRetry={loadData} />}

      <section className="mp-card" aria-labelledby="users-table-heading">
        <h3 id="users-table-heading" className="mp-section-title">
          Users ({users.length})
        </h3>
        {users.length === 0 ? (
          <div className="mp-state-box" role="status">
            <p style={{ margin: 0 }}>
              No users found yet. Use the invitation form above to onboard your team.
            </p>
          </div>
        ) : (
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Reporting Manager</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = String(u._id) === String(currentUser?.id);
                  const currentManagerId = String(u.managerId?._id || u.managerId || "");
                  return (
                    <tr key={u._id}>
                      <td>
                        {u.firstName} {u.lastName}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <select
                          aria-label={`Role for ${u.email}`}
                          className="mp-input mp-input-compact"
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                        >
                          {Object.values(ROLES).map((role) => (
                            <option key={role} value={role}>
                              {ROLE_LABELS[role]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {u.role === ROLES.SALES_REPRESENTATIVE ? (
                          <select
                            aria-label={`Reporting manager for ${u.email}`}
                            className="mp-input mp-input-compact"
                            value={currentManagerId}
                            disabled={isSelf}
                            onChange={(e) => handleManagerChange(u, e.target.value)}
                          >
                            <option value="">Unassigned</option>
                            {salesManagers.map((mgr) => (
                              <option key={mgr._id} value={mgr._id}>
                                {mgr.firstName} {mgr.lastName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-secondary">—</span>
                        )}
                      </td>
                      <td>
                        <span className="mp-badge">{u.isActive ? "Active" : "Inactive"}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="mp-btn"
                          disabled={isSelf}
                          onClick={() => handleToggleStatus(u)}
                        >
                          {u.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mp-card" aria-labelledby="invitations-table-heading">
        <h3 id="invitations-table-heading" className="mp-section-title">
          Recent Invitations ({invitations.length})
        </h3>
        {invitations.length === 0 ? (
          <div className="mp-state-box" role="status">
            <p style={{ margin: 0 }}>
              No invitations have been sent yet. Create an invitation above to add a user.
            </p>
          </div>
        ) : (
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => {
                  const status = inv.usedAt
                    ? "Accepted"
                    : inv.revokedAt
                      ? "Revoked"
                      : new Date(inv.expiresAt) < new Date()
                        ? "Expired"
                        : "Pending";
                  return (
                    <tr key={inv._id}>
                      <td>{inv.email}</td>
                      <td>{ROLE_LABELS[inv.role] || inv.role}</td>
                      <td>
                        <span className="mp-badge">{status}</span>
                      </td>
                      <td>
                        {status === "Pending" && (
                          <button
                            type="button"
                            className="mp-btn"
                            onClick={() => handleRevokeInvitation(inv._id)}
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
