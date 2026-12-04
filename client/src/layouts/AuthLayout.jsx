import { Outlet } from "react-router-dom";
import { ThemeToggle } from "../components/common/ThemeToggle.jsx";

export function AuthLayout() {
  return (
    <div className="mp-shell">
      <header className="mp-header">
        <div className="mp-brand">
          <h1 className="mp-brand-title">MarketPulse</h1>
          <p className="mp-brand-subtitle">B2B Sales &amp; Marketing Intelligence</p>
        </div>
        <ThemeToggle />
      </header>

      <main className="mp-auth-main">
        <div className="mp-auth-container">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
