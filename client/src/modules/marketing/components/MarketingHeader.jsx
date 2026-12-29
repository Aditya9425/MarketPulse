import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { Link } from "react-router-dom";
import { MarketPulseMark } from "./MarketPulseMark.jsx";
import { MarketingThemeToggle } from "./MarketingThemeToggle.jsx";
import { getDemoWebsiteUrl, NAV_DROPDOWNS } from "../marketingContent.js";

export function MarketingHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef(null);
  const demoUrl = getDemoWebsiteUrl();

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 18;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!openDropdown && !mobileOpen) return undefined;

    const handlePointerDown = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setOpenDropdown(null);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMobileOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openDropdown, mobileOpen]);

  const closeAll = () => {
    setOpenDropdown(null);
    setMobileOpen(false);
  };

  return (
    <header className={`mp-mkt-header${scrolled ? " is-scrolled" : ""}`}>
      <div className="mp-mkt-container mp-mkt-header-inner">
        <Link to="/" className="mp-mkt-brand" onClick={closeAll} aria-label="MarketPulse home">
          <MarketPulseMark size={24} />
          <span>MarketPulse</span>
        </Link>

        <nav className="mp-mkt-nav" aria-label="Primary marketing navigation" ref={navRef}>
          {NAV_DROPDOWNS.map((group) => {
            const isOpen = openDropdown === group.id;
            return (
              <div className="mp-mkt-nav-item" key={group.id}>
                <button
                  type="button"
                  className="mp-mkt-nav-trigger"
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  onClick={() => setOpenDropdown(isOpen ? null : group.id)}
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    size={15}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className="mp-mkt-nav-chevron"
                  />
                </button>

                {isOpen && (
                  <div className="mp-mkt-dropdown" role="menu" aria-label={group.label}>
                    {group.items.map((item) => (
                      <a
                        key={item.label}
                        href={item.href}
                        role="menuitem"
                        className="mp-mkt-dropdown-link"
                        onClick={closeAll}
                      >
                        <span className="mp-mkt-dropdown-title">{item.label}</span>
                        <span className="mp-mkt-dropdown-desc">{item.description}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <a href="#security" className="mp-mkt-nav-trigger" onClick={closeAll}>
            Security
          </a>
          <a href="#experience" className="mp-mkt-nav-trigger" onClick={closeAll}>
            Resources
          </a>
        </nav>

        <div className="mp-mkt-header-right">
          <div className="mp-mkt-header-actions">
            <Link to="/login" className="mp-mkt-btn mp-mkt-btn-sm mp-mkt-btn-outline-dark">
              Sign In
            </Link>
            <a
              href="#product-showcase"
              className="mp-mkt-btn mp-mkt-btn-sm mp-mkt-btn-primary-dark"
            >
              <span>Explore the Platform</span>
              <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
            </a>
          </div>

          <MarketingThemeToggle />

          <button
            type="button"
            className="mp-mkt-mobile-toggle"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? (
              <X size={20} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Menu size={20} strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div
        className={`mp-mkt-mobile-drawer${mobileOpen ? " is-open" : ""}`}
        aria-label="Mobile navigation"
      >
        {NAV_DROPDOWNS.map((group) => (
          <div className="mp-mkt-mobile-group" key={group.id}>
            <span className="mp-mkt-mobile-label">{group.label}</span>
            {group.items.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="mp-mkt-mobile-link"
                onClick={closeAll}
              >
                {item.label}
              </a>
            ))}
          </div>
        ))}
        <div className="mp-mkt-mobile-group">
          <span className="mp-mkt-mobile-label">More</span>
          <a href="#security" className="mp-mkt-mobile-link" onClick={closeAll}>
            Security &amp; Governance
          </a>
          <a href="#experience" className="mp-mkt-mobile-link" onClick={closeAll}>
            Product Experience
          </a>
          {demoUrl && (
            <a
              href={demoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mp-mkt-mobile-link"
              onClick={closeAll}
            >
              Aurelia ERP Demo Website
            </a>
          )}
        </div>
        <div className="mp-mkt-mobile-actions">
          <Link to="/login" className="mp-mkt-btn mp-mkt-btn-outline-dark" onClick={closeAll}>
            Sign In
          </Link>
          <a
            href="#product-showcase"
            className="mp-mkt-btn mp-mkt-btn-primary-dark"
            onClick={closeAll}
          >
            <span>Explore the Platform</span>
            <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
