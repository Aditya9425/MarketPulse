import { useEffect, useRef, useState } from "react";
import { useScrollReveal } from "../hooks/useScrollReveal.js";
import { WORKFLOW_STAGES } from "../marketingContent.js";

export function HowItWorks() {
  const [activeIndex, setActiveIndex] = useState(0);
  const stageRefs = useRef([]);
  const headReveal = useScrollReveal();

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") {
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-stage-index"));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      {
        rootMargin: "-36% 0px -44% 0px",
        threshold: 0.01
      }
    );

    stageRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, []);

  const handleSelectStage = (idx) => {
    setActiveIndex(idx);
    const node = stageRefs.current[idx];
    if (node && typeof node.scrollIntoView === "function") {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      node.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    }
  };

  return (
    <section
      id="how-it-works"
      className="mp-mkt-section mp-mkt-band-dark mp-mkt-how"
      aria-labelledby="how-heading"
    >
      <div className="mp-mkt-arc-bg mp-mkt-arc-dark" aria-hidden="true">
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 640, height: 640, right: "-16%", bottom: "-10%" }}
        />
      </div>

      <div className="mp-mkt-container mp-mkt-z1">
        <div
          ref={headReveal.ref}
          className={`mp-mkt-section-head mp-mkt-reveal${headReveal.isVisible ? " is-visible" : ""}`}
        >
          <span className="mp-mkt-eyebrow-rule">How MarketPulse Works</span>
          <h2 id="how-heading" className="mp-mkt-h2">
            From First Interaction to <span className="mp-mkt-h2-muted">Business Opportunity.</span>
          </h2>
          <p className="mp-mkt-lead">
            Capture website signals, calculate deterministic buying intent, manage leads and measure
            campaign attribution — all inside MarketPulse.
          </p>
        </div>

        <div className="mp-mkt-how-grid">
          <div className="mp-mkt-stages" role="list" aria-label="MarketPulse workflow stages">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const isActive = idx === activeIndex;
              return (
                <article
                  key={stage.id}
                  ref={(el) => {
                    stageRefs.current[idx] = el;
                  }}
                  data-stage-index={idx}
                  role="listitem"
                  className={`mp-mkt-stage${isActive ? " is-active" : ""}`}
                  onClick={() => handleSelectStage(idx)}
                >
                  <span className="mp-mkt-stage-node" aria-hidden="true" />
                  <div className="mp-mkt-stage-head">
                    <span className="mp-mkt-stage-num">{stage.step}</span>
                    <h3 className="mp-mkt-stage-title">{stage.title}</h3>
                  </div>
                  <p className="mp-mkt-stage-summary">{stage.summary}</p>
                  <p className="mp-mkt-stage-detail">{stage.detail}</p>
                  <div className="mp-mkt-stage-tags">
                    {stage.tags.map((tag) => (
                      <span key={tag} className="mp-mkt-stage-tag">
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="mp-mkt-stage-mobile-img">
                    <img
                      src={stage.image}
                      alt={stage.alt}
                      width={1600}
                      height={1000}
                      loading="lazy"
                    />
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mp-mkt-how-sticky">
            <div className="mp-mkt-laptop">
              <div className="mp-mkt-laptop-lid">
                <div className="mp-mkt-laptop-notch" aria-hidden="true" />
                <div className="mp-mkt-screen-viewport">
                  {WORKFLOW_STAGES.map((stage, idx) => (
                    <img
                      key={stage.id}
                      src={stage.image}
                      alt={stage.alt}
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
              <div className="mp-mkt-laptop-base" aria-hidden="true" />
            </div>

            <div className="mp-mkt-dots" role="group" aria-label="Workflow stage indicators">
              {WORKFLOW_STAGES.map((stage, idx) => (
                <button
                  key={stage.id}
                  type="button"
                  aria-label={`Jump to stage ${stage.step}: ${stage.title}`}
                  aria-pressed={idx === activeIndex}
                  className={`mp-mkt-dot${idx === activeIndex ? " is-active" : ""}`}
                  onClick={() => handleSelectStage(idx)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
