import { BarChart3, Megaphone, Target, Users } from "lucide-react";
import { useScrollReveal } from "../hooks/useScrollReveal.js";
import { SCORING_WEIGHTS } from "../marketingContent.js";

export function CapabilitiesSection() {
  const topReveal = useScrollReveal();
  const cardsReveal = useScrollReveal({ threshold: 0.1 });

  return (
    <section
      id="capabilities"
      className="mp-mkt-section mp-mkt-band-dark mp-mkt-capabilities"
      aria-labelledby="capabilities-heading"
    >
      <div className="mp-mkt-arc-bg mp-mkt-arc-dark" aria-hidden="true">
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 680, height: 680, left: "-18%", top: "6%" }}
        />
      </div>

      <div className="mp-mkt-container mp-mkt-z1">
        <div
          ref={topReveal.ref}
          className={`mp-mkt-cap-top mp-mkt-reveal${topReveal.isVisible ? " is-visible" : ""}`}
        >
          <div className="mp-mkt-cap-copy">
            <span className="mp-mkt-eyebrow-left">Intelligence &amp; Capabilities</span>
            <h2 id="capabilities-heading" className="mp-mkt-h2">
              Built-in Intelligence for <span className="mp-mkt-h2-muted">Measurable Growth.</span>
            </h2>
            <p className="mp-mkt-lead">
              Practical, deterministic workflows designed to help sales and marketing teams focus on
              qualified accounts, govern the pipeline and measure real campaign outcomes.
            </p>
          </div>

          <div className="mp-mkt-laptop">
            <div className="mp-mkt-laptop-lid">
              <div className="mp-mkt-laptop-notch" aria-hidden="true" />
              <div className="mp-mkt-screen-viewport">
                <img
                  src="/marketing/leads-dark.webp"
                  alt="MarketPulse Leads module displaying structured B2B opportunities, values and stage badges."
                  width={1600}
                  height={1000}
                  loading="lazy"
                  className="mp-mkt-screen-img"
                />
              </div>
            </div>
            <div className="mp-mkt-laptop-base" aria-hidden="true" />
          </div>
        </div>

        <div
          ref={cardsReveal.ref}
          className={`mp-mkt-cap-grid mp-mkt-stagger${cardsReveal.isVisible ? " is-visible" : ""}`}
        >
          <article className="mp-mkt-cap-card">
            <span className="mp-mkt-cap-icon" aria-hidden="true">
              <Target size={19} strokeWidth={1.85} />
            </span>
            <h3 className="mp-mkt-cap-title">Intent Scoring</h3>
            <p className="mp-mkt-cap-desc">
              A deterministic scoring engine that awards approved weights for verified website
              actions, capped at 100.
            </p>
            <div className="mp-mkt-mini-preview" aria-label="Approved intent scoring weights">
              <div className="mp-mkt-mini-score-row">
                <div>
                  <span className="mp-mkt-mini-label">Scoring Cap</span>
                  <div className="mp-mkt-mini-score-val">
                    100 <small>pts</small>
                  </div>
                </div>
                <span className="mp-mkt-green-pill">High ≥ 70</span>
              </div>
              <div className="mp-mkt-mini-bars" aria-hidden="true">
                {SCORING_WEIGHTS.map((item, idx) => (
                  <div
                    key={item.label}
                    className={`mp-mkt-mini-bar${item.points >= 20 ? " is-green" : ""}`}
                    style={{
                      height: `${Math.max(24, (item.points / 30) * 100)}%`,
                      animationDelay: `${idx * 65}ms`
                    }}
                    title={`${item.label}: +${item.points}`}
                  />
                ))}
              </div>
            </div>
          </article>

          <article className="mp-mkt-cap-card">
            <span className="mp-mkt-cap-icon" aria-hidden="true">
              <Users size={19} strokeWidth={1.85} />
            </span>
            <h3 className="mp-mkt-cap-title">Lead Management</h3>
            <p className="mp-mkt-cap-desc">
              Capture, qualify and progress B2B opportunities through an enforced seven-stage sales
              lifecycle with full history.
            </p>
            <div className="mp-mkt-mini-preview" aria-label="Lead lifecycle stages preview">
              <div className="mp-mkt-mini-rows">
                <div className="mp-mkt-mini-row">
                  <span>Initial Inquiry</span>
                  <span className="mp-mkt-mini-stage">New</span>
                </div>
                <div className="mp-mkt-mini-row">
                  <span>Active Discovery</span>
                  <span className="mp-mkt-mini-stage">Contacted</span>
                </div>
                <div className="mp-mkt-mini-row">
                  <span>Ready for Proposal</span>
                  <span className="mp-mkt-mini-stage is-green">Qualified</span>
                </div>
              </div>
            </div>
          </article>

          <article className="mp-mkt-cap-card">
            <span className="mp-mkt-cap-icon" aria-hidden="true">
              <Megaphone size={19} strokeWidth={1.85} />
            </span>
            <h3 className="mp-mkt-cap-title">Campaign Attribution</h3>
            <p className="mp-mkt-cap-desc">
              Associate target companies to campaigns and attribute enquiries and leads within exact
              UTC time windows.
            </p>
            <div className="mp-mkt-mini-preview" aria-label="Attribution rules summary">
              <span className="mp-mkt-mini-label">ANA-02 Attribution Model</span>
              <div className="mp-mkt-mini-tags">
                <span className="mp-mkt-mini-tag">UTC Windows</span>
                <span className="mp-mkt-mini-tag">Cohort Rate</span>
                <span className="mp-mkt-mini-tag">Audience History</span>
              </div>
            </div>
          </article>

          <article className="mp-mkt-cap-card">
            <span className="mp-mkt-cap-icon" aria-hidden="true">
              <BarChart3 size={19} strokeWidth={1.85} />
            </span>
            <h3 className="mp-mkt-cap-title">Business Analytics</h3>
            <p className="mp-mkt-cap-desc">
              Six RBAC-scoped dashboard charts powered by server-side MongoDB aggregations across
              leads, industries and reps.
            </p>
            <div className="mp-mkt-mini-preview" aria-label="Analytics chart visual motif">
              <span className="mp-mkt-mini-label">Pipeline &amp; Cohort Charts</span>
              <div className="mp-mkt-mini-bars" aria-hidden="true">
                {[58, 88, 66, 42, 74].map((height, idx) => (
                  <div
                    key={height}
                    className={`mp-mkt-mini-bar${idx === 1 ? " is-green" : ""}`}
                    style={{
                      height: `${height}%`,
                      animationDelay: `${idx * 75}ms`
                    }}
                  />
                ))}
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
