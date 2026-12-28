import { ROLE_LABELS, ROLES } from "../../utils/roles.js";

export const ROLE_DESCRIPTIONS = Object.freeze({
  [ROLES.ADMIN]: "Administrator",
  [ROLES.SALES_MANAGER]: "Sales Manager",
  [ROLES.SALES_REPRESENTATIVE]: "Sales Representative",
  [ROLES.MARKETING_MANAGER]: "Marketing Manager"
});

export const SECURITY_ACTIVITY_ACTIONS = new Set([
  "USER_LOGIN_SUCCESS",
  "USER_LOGIN_FAILED",
  "PASSWORD_CHANGED",
  "USER_LOGOUT",
  "TOKEN_REFRESH_REUSE_DETECTED",
  "ADMIN_PASSWORD_RESET"
]);

const PASSWORD_RULES = Object.freeze([
  {
    id: "length",
    label: "At least 10 characters",
    test: (value) => value.length >= 10
  },
  {
    id: "uppercase",
    label: "One uppercase letter (A–Z)",
    test: (value) => /[A-Z]/.test(value)
  },
  {
    id: "lowercase",
    label: "One lowercase letter (a–z)",
    test: (value) => /[a-z]/.test(value)
  },
  {
    id: "number",
    label: "One number (0–9)",
    test: (value) => /[0-9]/.test(value)
  }
]);

const STRENGTH_LABELS = Object.freeze(["—", "Weak", "Fair", "Good", "Strong"]);

export function evaluatePasswordPolicy(password = "") {
  const value = String(password);
  const requirements = PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    met: rule.test(value)
  }));
  const score = value ? requirements.filter((item) => item.met).length : 0;

  let tone = "empty";
  if (score === 1) tone = "weak";
  else if (score === 2) tone = "fair";
  else if (score === 3) tone = "good";
  else if (score === 4) tone = "strong";

  return {
    requirements,
    score,
    maxScore: PASSWORD_RULES.length,
    label: STRENGTH_LABELS[score] || "—",
    tone
  };
}

export function getUserInitials(user) {
  if (!user) return "U";
  const first = (user.firstName || "").trim().charAt(0);
  const last = (user.lastName || "").trim().charAt(0);
  return `${first}${last}`.toUpperCase() || "U";
}

export function getRoleDescription(role) {
  if (!role) return "Team Member";
  return ROLE_DESCRIPTIONS[role] || ROLE_LABELS[role] || role;
}

export function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const datePart = date.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric"
  });
  const timePart = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit"
  });
  return `${datePart}, ${timePart}`;
}

export function formatActivityTimestamp(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const now = new Date();
  const isSameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const timePart = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit"
  });

  if (isSameDay(date, now)) {
    return `Today, ${timePart}`;
  }
  if (isSameDay(date, yesterday)) {
    return `Yesterday, ${timePart}`;
  }
  return formatDateTime(date);
}

export function parseUserAgentSummary(userAgent = "") {
  const ua = String(userAgent || "").trim();
  if (!ua) return "";

  let browser = "";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Chromium\//i.test(ua)) browser = "Chrome";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";

  let os = "";
  if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Linux/i.test(ua)) os = "Linux";

  if (browser && os) return `${browser} · ${os}`;
  return browser || os || "";
}

export function isAuditEntryForUser(entry, user) {
  if (!entry || !user) return false;
  const userId = String(user.id || user._id || "");
  const actorId = String(entry.actorId?._id || entry.actorId?.id || entry.actorId || "");
  const entityId = String(entry.entityId || "");
  const userEmail = String(user.email || "").toLowerCase();
  const entryEmail = String(entry.after?.email || entry.before?.email || "").toLowerCase();

  if (userId && (actorId === userId || entityId === userId)) return true;
  if (userEmail && entryEmail && entryEmail === userEmail) return true;
  return false;
}

export function mapSecurityEvent(entry) {
  const uaSummary = parseUserAgentSummary(entry.userAgent);
  const reason = entry.after?.reason;

  switch (entry.action) {
    case "USER_LOGIN_SUCCESS":
      return {
        id: String(entry._id),
        title: "Successful login",
        description: uaSummary || "Signed in to MarketPulse",
        timestamp: formatActivityTimestamp(entry.timestamp),
        rawTimestamp: entry.timestamp,
        tone: "success"
      };
    case "PASSWORD_CHANGED":
      return {
        id: String(entry._id),
        title: "Password changed",
        description: "Account password was updated",
        timestamp: formatActivityTimestamp(entry.timestamp),
        rawTimestamp: entry.timestamp,
        tone: "neutral"
      };
    case "USER_LOGIN_FAILED": {
      const reasonText =
        reason === "account_inactive"
          ? "Account is deactivated"
          : reason === "invalid_credentials"
            ? "Incorrect password"
            : "Authentication failed";
      return {
        id: String(entry._id),
        title: "Failed login attempt",
        description: uaSummary ? `${reasonText} · ${uaSummary}` : reasonText,
        timestamp: formatActivityTimestamp(entry.timestamp),
        rawTimestamp: entry.timestamp,
        tone: "danger"
      };
    }
    case "TOKEN_REFRESH_REUSE_DETECTED":
      return {
        id: String(entry._id),
        title: "Session revoked",
        description: "Refresh token reuse detected; session family revoked",
        timestamp: formatActivityTimestamp(entry.timestamp),
        rawTimestamp: entry.timestamp,
        tone: "danger"
      };
    case "ADMIN_PASSWORD_RESET":
      return {
        id: String(entry._id),
        title: "Password reset",
        description: "Password was reset by an administrator",
        timestamp: formatActivityTimestamp(entry.timestamp),
        rawTimestamp: entry.timestamp,
        tone: "neutral"
      };
    case "USER_LOGOUT":
      return {
        id: String(entry._id),
        title: "Signed out",
        description: uaSummary || "Session ended by user",
        timestamp: formatActivityTimestamp(entry.timestamp),
        rawTimestamp: entry.timestamp,
        tone: "neutral"
      };
    default:
      return null;
  }
}
