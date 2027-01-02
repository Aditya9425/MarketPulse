import { useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { DemoLayout } from "./components/DemoLayout.jsx";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import {
  clearDemoContext,
  exchangeDemoHandoffTicket,
  extractAndStripDemoTicket,
  getDemoEntryReturnUrl,
  isDemoContextActive,
  readDemoContext,
  saveDemoContext
} from "./demo/demoContext.js";
import { About } from "./pages/About.jsx";
import { Contact } from "./pages/Contact.jsx";
import { Home } from "./pages/Home.jsx";
import { Pricing } from "./pages/Pricing.jsx";
import { Product } from "./pages/Product.jsx";
import {
  getConsentStatus,
  grantConsent,
  trackBrochureDownload,
  trackPageVisit,
  withdrawConsent
} from "./tracking/tracker.js";

function initializeDemoState() {
  const stored = readDemoContext();
  if (!stored) return { context: null, expired: false };
  if (isDemoContextActive(stored)) {
    return { context: stored, expired: false };
  }
  clearDemoContext();
  return { context: null, expired: true };
}

export function DemoAppRoutes() {
  const location = useLocation();
  const [consentStatus, setConsentStatus] = useState(() => getConsentStatus());

  const [demoState, setDemoState] = useState(() => initializeDemoState());
  const [demoExchanging, setDemoExchanging] = useState(
    () => typeof window !== "undefined" && (window.location.hash || "").startsWith("#demoTicket=")
  );
  const [demoError, setDemoError] = useState("");
  const handledTicketRef = useRef(false);
  const expiryTimerRef = useRef(null);

  const demoContext = demoState.context;
  const demoExpired = demoState.expired;
  const isDemoMode = Boolean(demoContext && isDemoContextActive(demoContext));

  // Extract `#demoTicket=...` synchronously on arrival, strip fragment immediately,
  // and exchange it once (guarded against React StrictMode double-effects).
  useEffect(() => {
    if (handledTicketRef.current) return;
    const { ticket, hadFragment, malformed } = extractAndStripDemoTicket();
    if (!hadFragment) return;

    handledTicketRef.current = true;
    if (malformed || !ticket) {
      clearDemoContext();
      setDemoExchanging(false);
      setDemoState({ context: null, expired: false });
      setDemoError(
        "The MarketPulse demo handoff link is invalid. Please launch Aurelia ERP from MarketPulse Demo Mode again."
      );
      return;
    }

    setDemoExchanging(true);
    setDemoError("");

    exchangeDemoHandoffTicket(ticket)
      .then((result) => {
        if (!result.ok || !result.data?.active) {
          clearDemoContext();
          setDemoState({ context: null, expired: result.error?.code === "DEMO_SESSION_EXPIRED" });
          setDemoError(
            result.error?.message ||
              "Unable to verify your demo handoff link. It may have expired or already been used."
          );
          return;
        }
        const saved = saveDemoContext(result.data);
        setDemoState({ context: saved, expired: false });
        setDemoError("");
      })
      .catch(() => {
        clearDemoContext();
        setDemoState({ context: null, expired: false });
        setDemoError(
          "Unable to reach MarketPulse to verify your demo handoff. Please return to MarketPulse and try again."
        );
      })
      .finally(() => {
        setDemoExchanging(false);
      });
  }, []);

  // Expire tab-scoped demo mode automatically when parent demo session `expiresAt` elapses.
  useEffect(() => {
    if (expiryTimerRef.current) {
      window.clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
    if (!demoContext?.expiresAt) return undefined;

    const remainingMs = new Date(demoContext.expiresAt).getTime() - Date.now();
    if (Number.isNaN(remainingMs) || remainingMs <= 0) {
      clearDemoContext();
      setDemoState({ context: null, expired: true });
      return undefined;
    }

    expiryTimerRef.current = window.setTimeout(
      () => {
        clearDemoContext();
        setDemoState({ context: null, expired: true });
      },
      Math.min(remainingMs, 2_147_483_647)
    );

    return () => {
      if (expiryTimerRef.current) {
        window.clearTimeout(expiryTimerRef.current);
        expiryTimerRef.current = null;
      }
    };
  }, [demoContext?.expiresAt]);

  // Never send production browsing tracking events while in demo mode,
  // while exchanging a handoff ticket, or after an expired demo tab until fresh public visit.
  useEffect(() => {
    if (isDemoMode || demoExchanging || demoExpired) return;
    if (consentStatus === "granted") {
      trackPageVisit(location.pathname);
    }
  }, [location.pathname, consentStatus, isDemoMode, demoExchanging, demoExpired]);

  const handleAcceptConsent = () => {
    if (isDemoMode) return;
    grantConsent();
    setConsentStatus("granted");
  };

  const handleDeclineConsent = () => {
    if (isDemoMode) return;
    withdrawConsent();
    setConsentStatus("denied");
  };

  const handleWithdrawConsent = () => {
    withdrawConsent();
    setConsentStatus("denied");
  };

  const handleBrochureDownload = (sourcePage) => {
    // Brochure remains viewable/downloadable in demo mode (and after expiry) without firing production tracking.
    if (isDemoMode || demoExchanging || demoExpired) return;
    trackBrochureDownload(sourcePage);
  };

  const handleExitDemoMode = () => {
    clearDemoContext();
    setDemoState({ context: null, expired: false });
    setDemoError("");
  };

  const returnUrl = demoContext?.returnUrl || getDemoEntryReturnUrl();

  return (
    <Routes>
      <Route
        element={
          <DemoLayout
            consentStatus={consentStatus}
            onAcceptConsent={handleAcceptConsent}
            onDeclineConsent={handleDeclineConsent}
            onWithdrawConsent={handleWithdrawConsent}
            demoMode={isDemoMode}
            demoContext={demoContext}
            demoExchanging={demoExchanging}
            demoError={demoError}
            demoExpired={demoExpired}
            demoReturnUrl={returnUrl}
            onDismissDemoError={() => setDemoError("")}
            onExitDemoMode={handleExitDemoMode}
          />
        }
      >
        <Route path="/" element={<Home onDownloadBrochure={() => handleBrochureDownload("/")} />} />
        <Route
          path="/product"
          element={<Product onDownloadBrochure={() => handleBrochureDownload("/product")} />}
        />
        <Route
          path="/pricing"
          element={<Pricing onDownloadBrochure={() => handleBrochureDownload("/pricing")} />}
        />
        <Route path="/about" element={<About />} />
        <Route
          path="/contact"
          element={<Contact consentStatus={consentStatus} demoMode={isDemoMode} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <DemoAppRoutes />
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
