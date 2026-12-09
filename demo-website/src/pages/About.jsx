import { ArrowRight, BookOpenCheck, Compass, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardHeader, CardTitle } from "../components/ui/card.jsx";

const PILLARS = [
  {
    icon: Compass,
    title: "Real-Time Inventory",
    description:
      "Replace manual registers with unified gross weight, net weight, and HUID barcode tracking."
  },
  {
    icon: BookOpenCheck,
    title: "Karigar Accounting",
    description:
      "Maintain transparent issue/receipt ledgers, wastage tolerances, and order timelines."
  },
  {
    icon: ShieldCheck,
    title: "Compliant Billing",
    description:
      "Standardize multi-city showroom invoicing, old-gold exchange settlements, and GST audits."
  }
];

export function About() {
  return (
    <div className="space-y-12">
      <section
        aria-labelledby="about-heading"
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-10"
      >
        <div className="max-w-3xl space-y-5">
          <Badge variant="gold">Our Identity</Badge>
          <h1
            id="about-heading"
            className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl"
          >
            About Aurelia ERP
          </h1>
          <p className="text-base leading-relaxed text-[var(--muted)] sm:text-lg">
            Aurelia ERP is a fictional jewellery-industry ERP software vendor built as the
            designated V1 demonstration website for MarketPulse.
          </p>
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            Our platform helps family-owned jewellers and multi-city retail chains replace manual
            registers with real-time inventory, karigar accounting, and compliant billing.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild variant="secondary">
              <Link to="/product">Explore Modules</Link>
            </Button>
            <Button asChild>
              <Link to="/contact">
                <span>Contact Sales</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section aria-label="Platform principles" className="grid gap-5 md:grid-cols-3">
        {PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <Card key={pillar.title}>
              <CardHeader className="space-y-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--gold)]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <CardTitle className="text-base">{pillar.title}</CardTitle>
                <p className="text-sm leading-relaxed text-[var(--muted)]">{pillar.description}</p>
              </CardHeader>
            </Card>
          );
        })}
      </section>
    </div>
  );
}
