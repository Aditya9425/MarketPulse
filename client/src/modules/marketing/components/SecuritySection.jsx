import { useState } from "react";
import { Database, FileText, History, Layers, Lock, ShieldCheck, Users } from "lucide-react";
import { useScrollReveal } from "../hooks/useScrollReveal.js";
import { SECURITY_CARDS } from "../marketingContent.js";

const ICON_MAP = {
  users: Users,
  layers: Layers,
  fileText: FileText,
  shield: ShieldCheck
};

const SECURITY_VIEWS = [
  {
    id: "users",
    label: "User Management",
    image: "/marketing/users-dark.webp",
    alt: "MarketPulse User Management screen showing Admin, Sales Manager, Sales Representative and Marketing Manager role controls."
  },
  {
    id: "audit",
    label: "Audit Logs",
    image: "/marketing/audit-logs-dark.webp",
    alt: "MarketPulse Audit Logs screen displaying recorded administrative role changes, invitations and sign-in events."
  }
];

export function SecuritySection() {
  const [activeView, setActiveView] = useState("users");
  const leftReveal = useScrollReveal();
  const rightReveal = useScrollReveal({ threshold: 0.1 });
  const stripReveal = useScrollReveal({ threshold: 0.2 });

  return (
    <section
      id="security"
      className="mp-mkt-section mp-mkt-band-light mp-mkt-security"
      aria-labelledby="security-heading"
    >
      <div className="mp-mkt-arc-bg mp-mkt-arc-light" aria-hidden="true">
        <div
          className="mp-mkt-arc-ring"
          style={{ width: 640, height: 640, right: "-16%", bottom: "-24%" }}
        />
      </div>

      <div className="mp-mkt-container mp-mkt-z1">
        <div className="mp-mkt-security-grid">
          <div
            ref={leftReveal.ref}
            className={`mp-mkt-security-left mp-mkt-reveal${
              leftReveal.isVisible ? " is-visible" : ""
            }`}
          >
            <span className="mp-mkt-eyebrow-left">Security &amp; Governance</span>
            <h2 id="security-heading" className="mp-mkt-h2">
              Enterprise-Grade Control and <span className="mp-mkt-h2-muted">Security.</span>
            </h2>
            <p className="mp-mkt-lead">
              A role-based platform with backend-enforced ownership, sanitized audit trails and
              invitation-only access controls.
            </p>

            <div className="mp-mkt-sec-cards">
              {SECURITY_CARDS.map((card) => {
                const Icon = ICON_MAP[card.icon] || ShieldCheck;
                return (
                  <article key={card.id} className="mp-mkt-sec-card">
                    <span className="mp-mkt-sec-icon" aria-hidden="true">
                      <Icon size={18} strokeWidth={1.85} />
                    </span>
                    <h3 className="mp-mkt-sec-title">{card.title}</h3>
                    <p className="mp-mkt-sec-desc">{card.description}</p>
                  </article>
                );
              })}
            </div>
          </div>

          <div
            ref={rightReveal.ref}
            className={`mp-mkt-reveal mp-mkt-reveal-scale${
              rightReveal.isVisible ? " is-visible" : ""
            }`}
          >
            <div style={{ display: "flex", justifyContent: "center" }}>
              <div className="mp-mkt-sec-toggle" role="tablist" aria-label="Governance screens">
                {SECURITY_VIEWS.map((view) => (
                  <button
                    key={view.id}
                    type="button"
                    role="tab"
                    aria-selected={activeView === view.id}
                    className={`mp-mkt-sec-tab${activeView === view.id ? " is-active" : ""}`}
                    onClick={() => setActiveView(view.id)}
                  >
                    {view.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mp-mkt-laptop">
              <div className="mp-mkt-laptop-lid">
                <div className="mp-mkt-laptop-notch" aria-hidden="true" />
                <div className="mp-mkt-screen-viewport">
                  {SECURITY_VIEWS.map((view) => (
                    <img
                      key={view.id}
                      src={view.image}
                      alt={view.alt}
                      width={1600}
                      height={1000}
                      loading="lazy"
                      aria-hidden={activeView !== view.id}
                      className={`mp-mkt-screen-img mp-mkt-crossfade-img${
                        activeView === view.id ? " is-active" : ""
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="mp-mkt-laptop-base" aria-hidden="true" />
              <div className="mp-mkt-plinth" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div
          ref={stripReveal.ref}
          className={`mp-mkt-trust-strip mp-mkt-reveal${stripReveal.isVisible ? " is-visible" : ""}`}
        >
          <div className="mp-mkt-trust-lead">
            <ShieldCheck size={28} strokeWidth={1.9} aria-hidden="true" />
            <span>A governed and traceable platform for your team.</span>
          </div>
          <div className="mp-mkt-trust-pills">
            <span className="mp-mkt-trust-pill">
              <Lock size={15} strokeWidth={2} aria-hidden="true" />
              <span>Access Control</span>
            </span>
            <span className="mp-mkt-trust-pill">
              <Database size={15} strokeWidth={2} aria-hidden="true" />
              <span>Data Protection</span>
            </span>
            <span className="mp-mkt-trust-pill">
              <History size={15} strokeWidth={2} aria-hidden="true" />
              <span>Audit Traceability</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
