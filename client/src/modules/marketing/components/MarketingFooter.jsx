import { Link } from "react-router-dom";
import { MarketPulseMark } from "./MarketPulseMark.jsx";
import { getDemoWebsiteUrl } from "../marketingContent.js";

export function MarketingFooter() {
  const demoUrl = getDemoWebsiteUrl();

  return (
    <footer className="mp-mkt-footer">
      <div className="mp-mkt-container">
        <div className="mp-mkt-footer-grid">
          <div className="mp-mkt-footer-brand">
            <Link to="/" className="mp-mkt-brand" aria-label="MarketPulse home">
              <MarketPulseMark size={22} />
              <span>MarketPulse</span>
            </Link>
            <p className="mp-mkt-footer-tagline">
              B2B Sales &amp; Marketing Intelligence for connected customer, pipeline and campaign
              performance.
            </p>
          </div>

          <div className="mp-mkt-footer-col">
            <h3>Platform</h3>
            <ul>
              <li>
                <a href="#platform">Overview</a>
              </li>
              <li>
                <a href="#product-showcase">Product Showcase</a>
              </li>
              <li>
                <a href="#how-it-works">How It Works</a>
              </li>
            </ul>
          </div>

          <div className="mp-mkt-footer-col">
            <h3>Capabilities</h3>
            <ul>
              <li>
                <a href="#capabilities">Intent Scoring</a>
              </li>
              <li>
                <a href="#capabilities">Lead Lifecycle</a>
              </li>
              <li>
                <a href="#capabilities">Campaign Attribution</a>
              </li>
            </ul>
          </div>

          <div className="mp-mkt-footer-col">
            <h3>Governance</h3>
            <ul>
              <li>
                <a href="#security">Role-Based Access</a>
              </li>
              <li>
                <a href="#security">Data Ownership</a>
              </li>
              <li>
                <a href="#security">Audit Logs</a>
              </li>
            </ul>
          </div>

          <div className="mp-mkt-footer-col">
            <h3>Access</h3>
            <ul>
              <li>
                <Link to="/login">Sign In</Link>
              </li>
              {demoUrl && (
                <li>
                  <a href={demoUrl} target="_blank" rel="noopener noreferrer">
                    Aurelia ERP Demo
                  </a>
                </li>
              )}
              <li>
                <a href="#experience">Explore Experience</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mp-mkt-footer-bottom">
          <span>© {new Date().getFullYear()} MarketPulse. All rights reserved.</span>
          <span>Single-organization B2B intelligence platform</span>
        </div>
      </div>
    </footer>
  );
}
