import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  Contact,
  LayoutGrid,
  Megaphone,
  TrendingUp
} from "lucide-react";
import { Link } from "react-router-dom";
import { useScrollReveal } from "../hooks/useScrollReveal.js";
import { SHOWCASE_MODULES } from "../marketingContent.js";

const ICON_MAP = {
  layoutGrid: LayoutGrid,
  building: Building2,
  contact: Contact,
  trendingUp: TrendingUp,
  megaphone: Megaphone,
  barChart: BarChart3
};

export function ProductShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const headReveal = useScrollReveal();
  const bodyReveal = useScrollReveal({ threshold: 0.08 });
  const activeModule = SHOWCASE_MODULES[activeIndex];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + SHOWCASE_MODULES.length) % SHOWCASE_MODULES.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % SHOWCASE_MODULES.length);
  };

  const handleTabKeyDown = (event, idx) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((idx + 1) % SHOWCASE_MODULES.length);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((idx - 1 + SHOWCASE_MODULES.length) % SHOWCASE_MODULES.length);
    }
  };

  const ctaHref = activeIndex === 0 ? null : activeIndex === 5 ? "#security" : "#how-it-works";

  return (
    <section
      id="product-showcase"
      className="mp-mkt-section mp-mkt-band-light mp-mkt-showcase"
      aria-labelledby="showcase-heading"
    >
      <div className="mp-mkt-arc-bg mp-mkt-arc-light" aria-hidden="true">
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 560, height: 560, left: "-16%", bottom: "-24%" }}
        />
      </div>

      <div className="mp-mkt-container mp-mkt-z1">
        <div
          ref={headReveal.ref}
          className={`mp-mkt-section-head mp-mkt-reveal${headReveal.isVisible ? " is-visible" : ""}`}
        >
          <span className="mp-mkt-pill-badge">
            <BarChart3 size={14} strokeWidth={2} aria-hidden="true" />
            <span>Product Showcase</span>
          </span>
          <h2 id="showcase-heading" className="mp-mkt-h2">
            Explore MarketPulse in Action.
          </h2>
          <p className="mp-mkt-lead">
            A closer look at the core modules that help you capture demand, manage relationships and
            measure revenue impact.
          </p>
        </div>

        <div className="mp-mkt-module-tabs" role="tablist" aria-label="MarketPulse modules">
          {SHOWCASE_MODULES.map((mod, idx) => {
            const Icon = ICON_MAP[mod.icon] || LayoutGrid;
            const isActive = idx === activeIndex;
            return (
              <button
                key={mod.id}
                type="button"
                role="tab"
                id={`showcase-tab-${mod.id}`}
                aria-selected={isActive}
                aria-controls={`showcase-panel-${mod.id}`}
                className={`mp-mkt-module-tab${isActive ? " is-active" : ""}`}
                onClick={() => setActiveIndex(idx)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
              >
                <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
                <span>{mod.label}</span>
              </button>
            );
          })}
        </div>

        <div
          ref={bodyReveal.ref}
          className={`mp-mkt-showcase-grid mp-mkt-reveal${bodyReveal.isVisible ? " is-visible" : ""}`}
        >
          <div>
            <div className="mp-mkt-tablet-stack">
              <div className="mp-mkt-tablet-frame">
                <div className="mp-mkt-screen-viewport">
                  {SHOWCASE_MODULES.map((mod, idx) => (
                    <img
                      key={mod.id}
                      src={mod.image}
                      alt={mod.alt}
                      width={1600}
                      height={1000}
                      loading="lazy"
                      aria-hidden={idx !== activeIndex}
                      className={`mp-mkt-screen-img mp-mkt-crossfade-img${
                        idx === activeIndex ? " is-active" : ""
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="mp-mkt-showcase-controls">
              <div className="mp-mkt-dots" role="group" aria-label="Module slide indicators">
                {SHOWCASE_MODULES.map((mod, idx) => (
                  <button
                    key={mod.id}
                    type="button"
                    aria-label={`View ${mod.label}`}
                    aria-pressed={idx === activeIndex}
                    className={`mp-mkt-dot${idx === activeIndex ? " is-active" : ""}`}
                    onClick={() => setActiveIndex(idx)}
                  />
                ))}
              </div>
              <div className="mp-mkt-arrows">
                <button
                  type="button"
                  className="mp-mkt-arrow-btn"
                  aria-label="Previous module"
                  onClick={handlePrev}
                >
                  <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="mp-mkt-arrow-btn"
                  aria-label="Next module"
                  onClick={handleNext}
                >
                  <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div
            key={activeModule.id}
            id={`showcase-panel-${activeModule.id}`}
            role="tabpanel"
            aria-labelledby={`showcase-tab-${activeModule.id}`}
            className="mp-mkt-showcase-panel"
          >
            <span className="mp-mkt-showcase-counter">
              {activeModule.index} / 0{SHOWCASE_MODULES.length}
            </span>
            <h3 className="mp-mkt-showcase-title">{activeModule.title}</h3>
            <p className="mp-mkt-showcase-desc">{activeModule.description}</p>
            <ul className="mp-mkt-checklist">
              {activeModule.bullets.map((bullet) => (
                <li key={bullet}>
                  <span className="mp-mkt-check-circle" aria-hidden="true">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
            {ctaHref ? (
              <a href={ctaHref} className="mp-mkt-btn mp-mkt-btn-primary-light">
                <span>{activeModule.ctaLabel}</span>
                <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
              </a>
            ) : (
              <Link to="/login" className="mp-mkt-btn mp-mkt-btn-primary-light">
                <span>{activeModule.ctaLabel}</span>
                <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
