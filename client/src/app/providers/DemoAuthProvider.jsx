import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { DemoAuthContext } from "../../context/DemoAuthContext.js";
import { clearDemoCsrfToken, setDemoSessionExpiredHandler } from "../../modules/demo/demoApi.js";
import * as demoService from "../../modules/demo/demo.service.js";

const EXPIRY_MESSAGE =
  "Your demo session has expired. Start a new session to continue exploring MarketPulse.";
const LOGOUT_MESSAGE = "You have exited the demo workspace.";

function isDemoPathname(pathname) {
  return pathname === "/demo" || pathname.startsWith("/demo/");
}

export function DemoAuthProvider({ children }) {
  const location = useLocation();
  const onDemoRoute = isDemoPathname(location.pathname);

  const [demoUser, setDemoUser] = useState(null);
  const [demoMeta, setDemoMeta] = useState(null);
  const [demoStatus, setDemoStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(() => onDemoRoute);
  const [demoNotice, setDemoNotice] = useState("");
  const [demoNoticeTone, setDemoNoticeTone] = useState("info");

  const hasAttemptedRestoreRef = useRef(false);
  const expiryTimerRef = useRef(null);

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimerRef.current) {
      window.clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
  }, []);

  const clearLocalSession = useCallback(
    (notice = "", tone = "info") => {
      clearExpiryTimer();
      clearDemoCsrfToken();
      setDemoUser(null);
      setDemoMeta(null);
      if (notice) {
        setDemoNotice(notice);
        setDemoNoticeTone(tone);
      }
    },
    [clearExpiryTimer]
  );

  const checkDemoStatus = useCallback(async ({ signal } = {}) => {
    try {
      const status = await demoService.getDemoStatus({ signal });
      setDemoStatus(status);
      return status;
    } catch {
      const unavailable = { enabled: false, available: false };
      setDemoStatus(unavailable);
      return unavailable;
    }
  }, []);

  const restoreDemoSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await demoService.getCurrentDemoSession();
      setDemoUser(data.user);
      setDemoMeta(data.demo);
      setDemoNotice("");
      return data;
    } catch (err) {
      clearDemoCsrfToken();
      setDemoUser(null);
      setDemoMeta(null);
      if (err?.code === "DEMO_SESSION_EXPIRED") {
        setDemoNotice(EXPIRY_MESSAGE);
        setDemoNoticeTone("warning");
      } else if (err?.status === 503 || err?.code === "DEMO_UNAVAILABLE") {
        setDemoNotice("Demo access is currently unavailable. Please try again later.");
        setDemoNoticeTone("danger");
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Register global 401 session-expired callback for `/api/v1/demo/data/*` and `/me`.
  useEffect(() => {
    setDemoSessionExpiredHandler((err) => {
      const message =
        err?.code === "DEMO_SESSION_EXPIRED" || err?.code === "DEMO_SESSION_REQUIRED"
          ? EXPIRY_MESSAGE
          : "Your demo session is no longer active. Please start a new demo session.";
      clearLocalSession(message, "warning");
    });

    return () => {
      setDemoSessionExpiredHandler(null);
      clearExpiryTimer();
    };
  }, [clearExpiryTimer, clearLocalSession]);

  // Restore an existing demo cookie session strictly when visiting `/demo/*`.
  // Reset attempt flag when leaving demo routes so SPA re-entry can re-check session state.
  useEffect(() => {
    if (!onDemoRoute) {
      hasAttemptedRestoreRef.current = false;
      setIsLoading(false);
      return;
    }
    if (hasAttemptedRestoreRef.current || (demoUser && demoMeta)) {
      return;
    }
    hasAttemptedRestoreRef.current = true;
    restoreDemoSession();
  }, [onDemoRoute, demoUser, demoMeta, restoreDemoSession]);

  // Proactively end client demo state when `expiresAt` elapses.
  useEffect(() => {
    clearExpiryTimer();
    if (!demoMeta?.expiresAt) return undefined;

    const expiresMs = new Date(demoMeta.expiresAt).getTime();
    if (Number.isNaN(expiresMs)) return undefined;

    const remainingMs = expiresMs - Date.now();
    if (remainingMs <= 0) {
      clearLocalSession(EXPIRY_MESSAGE, "warning");
      return undefined;
    }

    const cappedDelay = Math.min(remainingMs, 2_147_483_647);
    expiryTimerRef.current = window.setTimeout(() => {
      clearLocalSession(EXPIRY_MESSAGE, "warning");
    }, cappedDelay);

    return clearExpiryTimer;
  }, [demoMeta?.expiresAt, clearExpiryTimer, clearLocalSession]);

  const startDemo = useCallback(async () => {
    setDemoNotice("");
    const data = await demoService.startDemoSession();
    hasAttemptedRestoreRef.current = true;
    setDemoUser(data.user);
    setDemoMeta(data.demo);
    return data;
  }, []);

  const logoutDemo = useCallback(async () => {
    clearExpiryTimer();
    try {
      await demoService.logoutDemoSession();
    } finally {
      clearLocalSession(LOGOUT_MESSAGE, "info");
    }
  }, [clearExpiryTimer, clearLocalSession]);

  const clearDemoNotice = useCallback(() => {
    setDemoNotice("");
  }, []);

  const value = useMemo(
    () => ({
      demoUser,
      demoMeta,
      demoStatus,
      isDemoAuthenticated: Boolean(demoUser && demoMeta),
      isLoading,
      demoNotice,
      demoNoticeTone,
      clearDemoNotice,
      checkDemoStatus,
      restoreDemoSession,
      startDemo,
      logoutDemo
    }),
    [
      demoUser,
      demoMeta,
      demoStatus,
      isLoading,
      demoNotice,
      demoNoticeTone,
      clearDemoNotice,
      checkDemoStatus,
      restoreDemoSession,
      startDemo,
      logoutDemo
    ]
  );

  return <DemoAuthContext.Provider value={value}>{children}</DemoAuthContext.Provider>;
}
