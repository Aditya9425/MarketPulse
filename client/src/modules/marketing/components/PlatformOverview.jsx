import { useState } from "react";
import { ArrowRight, BarChart3, Megaphone, Target, Users } from "lucide-react";
import { useScrollReveal } from "../hooks/useScrollReveal.js";
import { OVERVIEW_PILLARS } from "../marketingContent.js";

const ICON_MAP = {
  users: Users,
  target: Target,
  megaphone: Megaphone,
  barChart: BarChart3
};

export function PlatformOverview() {
  const [activeId, setActiveId] = useState(OVERVIEW_PILLARS[0].id);
  const headReveal = useScrollReveal();
  const gridReveal = useScrollReveal({ threshold: 0.08 });

  return (
    <section
      id="platform"
      className="mp-mkt-section mp-mkt-band-light mp-mkt-overview"
      aria-labelledby="overview-heading"
    >
      <div className="mp-mkt-arc-bg mp-mkt-arc-light" aria-hidden="true">
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 620, height: 620, right: "-14%", top: "-18%" }}
        />
      </div>

      <div className="mp-mkt-container mp-mkt-z1">
        <div
          ref={headReveal.ref}
          className={`mp-mkt-section-head mp-mkt-reveal${headReveal.isVisible ? " is-visible" : ""}`}
        >
          <span className="mp-mkt-eyebrow-rule">The Platform</span>
          <h2 id="overview-heading" className="mp-mkt-h2">
            Everything You Need for Sales, Marketing and{" "}
            <span className="mp-mkt-h2-muted">Revenue.</span>
          </h2>
          <p className="mp-mkt-lead">
            A unified platform that connects customer data, website engagement, lead lifecycle
            management and campaign performance in one disciplined workspace.
          </p>
        </div>

        <div ref={gridReveal.ref} className="mp-mkt-overview-grid">
          <div
            className={`mp-mkt-pillar-list mp-mkt-stagger${gridReveal.isVisible ? " is-visible" : ""}`}
            role="tablist"
            aria-label="Platform intelligence pillars"
            aria-orientation="vertical"
          >
            {OVERVIEW_PILLARS.map((pillar) => {
              const Icon = ICON_MAP[pillar.icon] || BarChart3;
              const isActive = activeId === pillar.id;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`mp-mkt-pillar-btn${isActive ? " is-active" : ""}`}
                  onClick={() => setActiveId(pillar.id)}
                >
                  <span className="mp-mkt-pillar-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.85} />
                  </span>
                  <span className="mp-mkt-pillar-text">
                    <span className="mp-mkt-pillar-title">{pillar.title}</span>
                    <span className="mp-mkt-pillar-desc">{pillar.description}</span>
                  </span>
                  <ArrowRight
                    size={18}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="mp-mkt-pillar-arrow"
                  />
                </button>
              );
            })}
          </div>

          <div
            className={`mp-mkt-tablet-stack mp-mkt-reveal mp-mkt-reveal-scale${
              gridReveal.isVisible ? " is-visible" : ""
            }`}
          >
            <div className="mp-mkt-tablet-frame">
              <div className="mp-mkt-screen-viewport">
                {OVERVIEW_PILLARS.map((pillar) => (
                  <img
                    key={pillar.id}
                    src={pillar.image}
                    alt={pillar.alt}
                    width={1600}
                    height={1000}
                    loading="lazy"
                    aria-hidden={activeId !== pillar.id}
                    className={`mp-mkt-screen-img mp-mkt-crossfade-img${
                      activeId === pillar.id ? " is-active" : ""
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
