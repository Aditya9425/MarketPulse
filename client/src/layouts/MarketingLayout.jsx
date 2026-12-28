import { Outlet } from "react-router-dom";
import "../modules/marketing/marketing.css";
import { MarketingHeader } from "../modules/marketing/components/MarketingHeader.jsx";
import { MarketingFooter } from "../modules/marketing/components/MarketingFooter.jsx";

export function MarketingLayout() {
  return (
    <div className="mp-mkt-shell">
      <a href="#main-content" className="mp-mkt-skip-link">
        Skip to content
      </a>
      <MarketingHeader />
      <main id="main-content">
        <Outlet />
      </main>
      <MarketingFooter />
    </div>
  );
}
