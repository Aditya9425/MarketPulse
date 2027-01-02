import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext } from "../../context/AuthContext.js";
import { clearCsrfToken, setUnauthorizedHandler } from "../../services/api.js";
import * as authService from "../../modules/auth/auth.service.js";

const SESSION_EXPIRED_CODES = new Set([
  "INVALID_REFRESH_TOKEN",
  "TOKEN_REUSE_DETECTED",
  "ACCOUNT_INACTIVE"
]);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState("");

  const restoreSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const currentUser = await authService.getCurrentUser();
      setUser(currentUser);
      setSessionNotice("");
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((err) => {
      clearCsrfToken();
      setUser(null);
      if (err?.code && SESSION_EXPIRED_CODES.has(err.code)) {
        setSessionNotice("Your session expired or was revoked. Please sign in again.");
      }
    });
    restoreSession();

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [restoreSession]);

  const login = useCallback(async (credentials) => {
    setSessionNotice("");
    const authenticatedUser = await authService.login(credentials);
    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const acceptInvitation = useCallback(async (payload) => {
    setSessionNotice("");
    const activatedUser = await authService.acceptInvitation(payload);
    setUser(activatedUser);
    return activatedUser;
  }, []);

  const logout = useCallback(async () => {
    setSessionNotice("");
    try {
      await authService.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      sessionNotice,
      clearSessionNotice: () => setSessionNotice(""),
      login,
      acceptInvitation,
      logout,
      restoreSession
    }),
    [user, isLoading, sessionNotice, login, acceptInvitation, logout, restoreSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
