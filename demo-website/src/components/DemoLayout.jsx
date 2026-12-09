import { useState } from "react";
import { Gem, Menu, X } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { cn } from "../lib/utils.js";
import { ConsentBanner } from "./ConsentBanner.jsx";
import { ThemeToggle } from "./ThemeToggle.jsx";
import { Badge } from "./ui/badge.jsx";
import { Button } from "./ui/button.jsx";

const NAV_LINKS = [
  { to: "/", label: "Home" },
  { to: "/product", label: "Product" },
  { to: "/pricing", label: "Pricing" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" }
];

export function DemoLayout({
  consentStatus,
  onAcceptConsent,
  onDeclineConsent,
  onWithdrawConsent
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <header className="dw-glass sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4"
            onClick={() => setMobileMenuOpen(false)}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--gold-border)] bg-[var(--gold-soft)] text-[var(--gold)]">
              <Gem className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <strong className="text-sm font-semibold tracking-tight text-[var(--text)]">
                Aurelia ERP
              </strong>
              <span className="text-[11px] leading-none text-[var(--muted)]">
                Jewellery ERP Suite
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-6 md:flex">
              <nav className="flex items-center gap-1" aria-label="Primary navigation">
                {NAV_LINKS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    className={({ isActive }) =>
                      cn(
                        "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-[var(--surface-2)] text-[var(--text)]"
                          : "text-[var(--muted)] hover:bg-[var(--surface-2)]/60 hover:text-[var(--text)]"
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-2.5 md:border-l md:border-[var(--border)] md:pl-4">
              <ThemeToggle />
              <Button asChild size="sm" className="hidden rounded-full px-4 md:inline-flex">
                <Link to="/contact">Book Demo</Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="md:hidden"
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              >
                {mobileMenuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 md:hidden"
            aria-label="Mobile navigation"
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-[var(--surface-2)] text-[var(--text)]"
                        : "text-[var(--muted)] hover:bg-[var(--surface-2)]/60 hover:text-[var(--text)]"
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <Outlet />
      </main>

      <ConsentBanner
        visible={consentStatus === null}
        onAccept={onAcceptConsent}
        onDecline={onDeclineConsent}
      />

      <footer className="mt-12 border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Gem className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                <span className="text-sm font-semibold tracking-tight text-[var(--text)]">
                  Aurelia ERP
                </span>
              </div>
              <p className="max-w-md text-xs leading-relaxed text-[var(--muted)]">
                Aurelia ERP — Jewellery Business Software Demonstration. Unified bullion, karigar
                ledger, RFID vault inventory, and showroom billing.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[var(--muted)]">
              <Link to="/product" className="transition-colors hover:text-[var(--text)]">
                ERP Modules
              </Link>
              <Link to="/pricing" className="transition-colors hover:text-[var(--text)]">
                Plans &amp; Pricing
              </Link>
              <Link to="/about" className="transition-colors hover:text-[var(--text)]">
                Company Overview
              </Link>
              <Link to="/contact" className="transition-colors hover:text-[var(--text)]">
                Request Walkthrough
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-3 border-t border-[var(--border)] pt-6 sm:flex-row sm:items-center">
            <span className="text-xs text-[var(--muted)]">
              Designated MarketPulse V1 Demonstration Website
            </span>

            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={consentStatus === "granted" ? "gold" : "secondary"}>
                Tracking:{" "}
                {consentStatus === "granted"
                  ? "Active"
                  : consentStatus === "denied"
                    ? "Declined"
                    : "Not Set"}
              </Badge>
              {consentStatus === "granted" ? (
                <button
                  type="button"
                  onClick={onWithdrawConsent}
                  className="cursor-pointer text-xs font-medium text-[var(--muted)] underline underline-offset-4 transition-colors hover:text-[var(--text)]"
                >
                  Withdraw Tracking Consent
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onAcceptConsent}
                  className="cursor-pointer text-xs font-medium text-[var(--muted)] underline underline-offset-4 transition-colors hover:text-[var(--text)]"
                >
                  Enable Tracking
                </button>
              )}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
