import { ArrowRight, BarChart3, Check, Play } from "lucide-react";

export function HeroSection() {
  return (
    <section
      id="hero"
      className="mp-mkt-section mp-mkt-band-dark mp-mkt-hero"
      aria-labelledby="hero-heading"
    >
      <div className="mp-mkt-arc-bg mp-mkt-arc-dark" aria-hidden="true">
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 680, height: 680, right: "4%", top: "-10%" }}
        />
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 520, height: 520, left: "-18%", bottom: "-24%" }}
        />
      </div>

      <div className="mp-mkt-container mp-mkt-z1">
        <div className="mp-mkt-hero-grid">
          <div className="mp-mkt-hero-copy">
            <span className="mp-mkt-pill-badge mp-mkt-hero-badge">
              <BarChart3 size={15} strokeWidth={1.9} aria-hidden="true" />
              <span>B2B Sales &amp; Marketing Intelligence Platform</span>
            </span>

            <h1 id="hero-heading" className="mp-mkt-h1 mp-mkt-hero-title">
              Turn Business Signals into Real Opportunities.
            </h1>

            <p className="mp-mkt-lead mp-mkt-hero-desc">
              Unify customer relationships, website engagement, sales intelligence and marketing
              performance in one connected platform.
            </p>

            <div className="mp-mkt-hero-ctas">
              <a href="#product-showcase" className="mp-mkt-btn mp-mkt-btn-primary-dark">
                <span>Explore MarketPulse</span>
                <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
              </a>
              <a href="#how-it-works" className="mp-mkt-btn mp-mkt-btn-outline-dark">
                <Play size={15} strokeWidth={2} fill="currentColor" aria-hidden="true" />
                <span>See How It Works</span>
              </a>
            </div>

            <ul className="mp-mkt-hero-checks" aria-label="Core capabilities">
              <li>
                <Check size={15} strokeWidth={2.4} aria-hidden="true" />
                <span>Customer Intelligence</span>
              </li>
              <li>
                <Check size={15} strokeWidth={2.4} aria-hidden="true" />
                <span>Intent Scoring</span>
              </li>
              <li>
                <Check size={15} strokeWidth={2.4} aria-hidden="true" />
                <span>Campaign Analytics</span>
              </li>
            </ul>
          </div>

          <div className="mp-mkt-hero-visual">
            <div className="mp-mkt-laptop mp-mkt-hero-laptop">
              <div className="mp-mkt-laptop-lid">
                <div className="mp-mkt-laptop-notch" aria-hidden="true" />
                <div className="mp-mkt-screen-viewport">
                  <img
                    src="/marketing/dashboard-dark.webp"
                    alt="MarketPulse executive dashboard displaying KPI cards, leads by status and companies by industry."
                    width={1600}
                    height={1000}
                    fetchPriority="high"
                    className="mp-mkt-screen-img"
                  />
                </div>
              </div>
              <div className="mp-mkt-laptop-base" aria-hidden="true" />
              <div className="mp-mkt-plinth" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div className="mp-mkt-hero-footer-rule">
          <span className="mp-mkt-eyebrow-rule">Built for B2B Growth Teams</span>
        </div>
      </div>
    </section>
  );
}
