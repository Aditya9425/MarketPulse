import { ArrowRight, CheckCircle2, Gem, Layers, Play, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useScrollReveal } from "../hooks/useScrollReveal.js";
import { DEMO_HIGHLIGHTS, getDemoWebsiteUrl } from "../marketingContent.js";
import { MarketPulseMark } from "./MarketPulseMark.jsx";

const ICON_MAP = {
  play: Play,
  layers: Layers,
  shield: ShieldCheck,
  checkCircle: CheckCircle2
};

export function DemoSection() {
  const headReveal = useScrollReveal();
  const bodyReveal = useScrollReveal({ threshold: 0.1 });
  const demoUrl = getDemoWebsiteUrl();

  return (
    <section
      id="experience"
      className="mp-mkt-section mp-mkt-band-dark mp-mkt-demo"
      aria-labelledby="experience-heading"
    >
      <div className="mp-mkt-arc-bg mp-mkt-arc-dark" aria-hidden="true">
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 620, height: 620, left: "-18%", top: "-16%" }}
        />
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 540, height: 540, right: "-14%", bottom: "-24%" }}
        />
      </div>

      <div className="mp-mkt-container mp-mkt-z1">
        <div
          ref={headReveal.ref}
          className={`mp-mkt-section-head mp-mkt-reveal${headReveal.isVisible ? " is-visible" : ""}`}
        >
          <span className="mp-mkt-pill-badge">
            <Play size={13} strokeWidth={2} fill="currentColor" aria-hidden="true" />
            <span>Product Experience</span>
          </span>
          <h2 id="experience-heading" className="mp-mkt-h2">
            Explore MarketPulse &amp; <span className="mp-mkt-h2-muted">Aurelia ERP.</span>
          </h2>
          <p className="mp-mkt-lead">
            Inspect the MarketPulse platform workflows below, sign in to an authorised workspace, or
            visit the live Aurelia Jewellery ERP website that sends tracked engagement events.
          </p>
        </div>

        <div
          ref={bodyReveal.ref}
          className={`mp-mkt-demo-grid mp-mkt-reveal${bodyReveal.isVisible ? " is-visible" : ""}`}
        >
          <div className={`mp-mkt-demo-cards${demoUrl ? "" : " is-single"}`}>
            <a href="#product-showcase" className="mp-mkt-demo-card">
              <div className="mp-mkt-demo-card-head">
                <MarketPulseMark size={28} />
                <div>
                  <h3 className="mp-mkt-demo-brand-title">MarketPulse</h3>
                  <p className="mp-mkt-demo-brand-sub">Sales &amp; Marketing Intelligence</p>
                </div>
              </div>

              <div className="mp-mkt-laptop">
                <div className="mp-mkt-laptop-lid">
                  <div className="mp-mkt-laptop-notch" aria-hidden="true" />
                  <div className="mp-mkt-screen-viewport">
                    <img
                      src="/marketing/dashboard-dark.webp"
                      alt="MarketPulse platform executive dashboard preview."
                      width={1600}
                      height={1000}
                      loading="lazy"
                      className="mp-mkt-screen-img"
                    />
                  </div>
                </div>
                <div className="mp-mkt-laptop-base" aria-hidden="true" />
              </div>

              <div className="mp-mkt-demo-card-foot">
                <div>
                  <p className="mp-mkt-demo-card-cta-title">Explore MarketPulse</p>
                  <p className="mp-mkt-demo-card-cta-desc">
                    Review accounts, intent scores, leads and campaign attribution.
                  </p>
                </div>
                <span className="mp-mkt-demo-circle-arrow" aria-hidden="true">
                  <ArrowRight size={17} strokeWidth={2} />
                </span>
              </div>
            </a>

            {demoUrl && (
              <a
                href={demoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mp-mkt-demo-card"
              >
                <div className="mp-mkt-demo-card-head">
                  <Gem size={28} strokeWidth={1.7} aria-hidden="true" />
                  <div>
                    <h3 className="mp-mkt-demo-brand-title">Aurelia ERP</h3>
                    <p className="mp-mkt-demo-brand-sub">Jewellery Business Software</p>
                  </div>
                </div>

                <div className="mp-mkt-laptop">
                  <div className="mp-mkt-laptop-lid">
                    <div className="mp-mkt-laptop-notch" aria-hidden="true" />
                    <div className="mp-mkt-screen-viewport">
                      <img
                        src="/marketing/aurelia-erp-light.webp"
                        alt="Aurelia Jewellery ERP demonstration website connected to MarketPulse tracking."
                        width={1600}
                        height={1000}
                        loading="lazy"
                        className="mp-mkt-screen-img"
                      />
                    </div>
                  </div>
                  <div className="mp-mkt-laptop-base" aria-hidden="true" />
                </div>

                <div className="mp-mkt-demo-card-foot">
                  <div>
                    <p className="mp-mkt-demo-card-cta-title">Explore the Aurelia ERP Experience</p>
                    <p className="mp-mkt-demo-card-cta-desc">
                      Open the live tracked jewellery ERP demonstration website.
                    </p>
                  </div>
                  <span className="mp-mkt-demo-circle-arrow" aria-hidden="true">
                    <ArrowRight size={17} strokeWidth={2} />
                  </span>
                </div>
              </a>
            )}
          </div>

          <div className="mp-mkt-demo-list">
            {DEMO_HIGHLIGHTS.map((item) => {
              const Icon = ICON_MAP[item.icon] || CheckCircle2;
              return (
                <div key={item.title} className="mp-mkt-demo-list-item">
                  <span className="mp-mkt-demo-list-icon" aria-hidden="true">
                    <Icon size={16} strokeWidth={1.85} />
                  </span>
                  <div>
                    <h3 className="mp-mkt-demo-list-title">{item.title}</h3>
                    <p className="mp-mkt-demo-list-desc">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mp-mkt-final-ctas">
          <a href="#product-showcase" className="mp-mkt-btn mp-mkt-btn-primary-dark">
            <span>Explore MarketPulse</span>
            <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
          </a>
          <Link to="/login" className="mp-mkt-btn mp-mkt-btn-outline-dark">
            <span>Sign In</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
