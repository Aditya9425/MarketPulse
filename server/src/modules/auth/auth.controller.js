import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  getAccessCookieOptions,
  getCsrfCookieOptions,
  getRefreshCookieOptions
} from "../../config/cookies.js";
import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { generateCsrfToken } from "../../utils/tokens.js";
import * as authService from "./auth.service.js";

function setSessionCookies(res, { accessToken, rawRefreshToken, csrfToken }) {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, getAccessCookieOptions());
  res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, getRefreshCookieOptions());
  res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions());
}

export const getCsrfToken = asyncHandler(async (req, res) => {
  const token = req.cookies?.[CSRF_COOKIE_NAME] || generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, token, getCsrfCookieOptions());
  res.status(200).json(new ApiResponse({ csrfToken: token }, "CSRF token issued"));
});

export const login = asyncHandler(async (req, res) => {
  const { user, accessToken, rawRefreshToken, csrfToken } = await authService.loginUser({
    ...req.body,
    req
  });

  setSessionCookies(res, { accessToken, rawRefreshToken, csrfToken });
  res.status(200).json(new ApiResponse({ user, csrfToken }, "Login successful"));
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  const result = await authService.refreshSession({ rawRefreshToken, req });

  setSessionCookies(res, result);
  res
    .status(200)
    .json(new ApiResponse({ user: result.user, csrfToken: result.csrfToken }, "Session refreshed"));
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await authService.logoutUser({ rawRefreshToken, actor: req.user, req });
  clearAuthCookies(res);
  res.status(200).json(new ApiResponse({}, "Logged out successfully"));
});

export const me = asyncHandler(async (req, res) => {
  res.status(200).json(
    new ApiResponse(
      {
        user: {
          id: String(req.user._id),
          firstName: req.user.firstName,
          lastName: req.user.lastName,
          email: req.user.email,
          role: req.user.role,
          managerId: req.user.managerId ? String(req.user.managerId) : null,
          isActive: req.user.isActive,
          mustChangePassword: Boolean(req.user.mustChangePassword),
          emailVerifiedAt: req.user.emailVerifiedAt || null,
          lastLoginAt: req.user.lastLoginAt || null
        }
      },
      "Current user retrieved"
    )
  );
});

export const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword({
    userId: req.user._id,
    ...req.body,
    req
  });
  clearAuthCookies(res);
  res.status(200).json(new ApiResponse({}, "Password changed; please log in again"));
});

export const createInvitation = asyncHandler(async (req, res) => {
  const result = await authService.createInvitation({
    ...req.body,
    actor: req.user,
    req
  });
  res.status(201).json(new ApiResponse(result, "Invitation created"));
});

export const listInvitations = asyncHandler(async (_req, res) => {
  const invitations = await authService.listInvitations();
  res.status(200).json(new ApiResponse({ invitations }, "Invitations retrieved"));
});

export const revokeInvitation = asyncHandler(async (req, res) => {
  const result = await authService.revokeInvitation({
    invitationId: req.params.id,
    actor: req.user,
    req
  });
  res.status(200).json(new ApiResponse(result, "Invitation revoked"));
});

export const verifyInvitation = asyncHandler(async (req, res) => {
  const invitation = await authService.verifyInvitationToken(req.validated.query.token);
  res.status(200).json(new ApiResponse({ invitation }, "Invitation is valid"));
});

export const acceptInvitation = asyncHandler(async (req, res) => {
  const { user, accessToken, rawRefreshToken, csrfToken } = await authService.acceptInvitation({
    ...req.body,
    req
  });

  setSessionCookies(res, { accessToken, rawRefreshToken, csrfToken });
  res.status(201).json(new ApiResponse({ user, csrfToken }, "Account activated"));
});
