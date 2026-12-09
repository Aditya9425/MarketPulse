import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { DemoLayout } from "./components/DemoLayout.jsx";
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

export function DemoAppRoutes() {
  const location = useLocation();
  const [consentStatus, setConsentStatus] = useState(() => getConsentStatus());

  useEffect(() => {
    if (consentStatus === "granted") {
      trackPageVisit(location.pathname);
    }
  }, [location.pathname, consentStatus]);

  const handleAcceptConsent = () => {
    grantConsent();
    setConsentStatus("granted");
  };

  const handleDeclineConsent = () => {
    withdrawConsent();
    setConsentStatus("denied");
  };

  const handleWithdrawConsent = () => {
    withdrawConsent();
    setConsentStatus("denied");
  };

  const handleBrochureDownload = (sourcePage) => {
    trackBrochureDownload(sourcePage);
  };

  return (
    <Routes>
      <Route
        element={
          <DemoLayout
            consentStatus={consentStatus}
            onAcceptConsent={handleAcceptConsent}
            onDeclineConsent={handleDeclineConsent}
            onWithdrawConsent={handleWithdrawConsent}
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
        <Route path="/contact" element={<Contact consentStatus={consentStatus} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <DemoAppRoutes />
    </BrowserRouter>
  );
}

export default App;
