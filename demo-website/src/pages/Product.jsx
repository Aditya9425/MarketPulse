import { ArrowRight, Check, Coins, Download, Hammer, Store } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card.jsx";

const PRODUCT_MODULES = [
  {
    index: "01",
    icon: Coins,
    title: "Bullion & Rate Lock",
    description:
      "Automate 24K/22K/18K rate updates, customer advance rate-locking, and metal-to-cash hedging ledgers.",
    highlights: [
      "Automated purity-wise daily rate synchronization",
      "Customer advance booking & rate-lock contracts",
      "Metal-to-cash position & hedging ledger"
    ]
  },
  {
    index: "02",
    icon: Hammer,
    title: "Manufacturing & Karigar Ledger",
    description:
      "Manage issue/receipt vouchers, diamond assortment packets, and stage-wise wastage reconciliation.",
    highlights: [
      "Karigar metal issue & receipt voucher tracking",
      "Diamond & gemstone assortment packet accounting",
      "Stage-wise wastage & melting loss reconciliation"
    ]
  },
  {
    index: "03",
    icon: Store,
    title: "Showroom POS & Schemes",
    description:
      "Run monthly gold saving schemes, barcode stock audits in minutes, and loyalty programs.",
    highlights: [
      "Monthly gold saving scheme enrollment & maturity",
      "Rapid HUID / RFID barcode counter stock audits",
      "Multi-store billing, old-gold exchange & loyalty"
    ]
  }
];

export function Product({ onDownloadBrochure }) {
  return (
    <div className="space-y-14">
      <section
        aria-labelledby="product-heading"
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-10"
      >
        <div className="max-w-3xl space-y-5">
          <Badge variant="gold">Modular ERP Architecture</Badge>
          <h1
            id="product-heading"
            className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl"
          >
            Aurelia Jewellery ERP Modules
          </h1>
          <p className="text-base leading-relaxed text-[var(--muted)] sm:text-lg">
            Purpose-built for diamond, gold, and polki businesses managing high-value inventory
            across manufacturing units and retail showrooms.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild size="lg">
              <a
                href="/brochures/aurelia-erp-brochure.pdf"
                download="aurelia-erp-brochure.pdf"
                onClick={onDownloadBrochure}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Product Brochure (PDF)</span>
              </a>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link to="/contact">
                <span>Request Live Demo</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section aria-label="Module specifications" className="space-y-5">
        {PRODUCT_MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <Card key={mod.index} className="overflow-hidden">
              <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-medium text-[var(--gold)]">
                      MODULE {mod.index}
                    </span>
                    <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <CardHeader className="p-0">
                      <CardTitle className="text-xl">{mod.title}</CardTitle>
                    </CardHeader>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--muted)]">{mod.description}</p>
                </div>

                <CardContent className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-5 lg:col-span-5">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Included Capabilities
                  </p>
                  <ul className="space-y-2.5">
                    {mod.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm text-[var(--text)]"
                      >
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </div>
            </Card>
          );
        })}
      </section>
    </div>
  );
}
