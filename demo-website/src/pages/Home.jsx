import {
  ArrowRight,
  Download,
  Gem,
  Layers,
  ReceiptText,
  Scale,
  ScanBarcode,
  ShieldCheck
} from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card.jsx";

const COMMAND_MODULES = [
  {
    code: "01",
    title: "Bullion & Rate Lock",
    detail: "24K / 22K / 18K live rate ledger & advance hedging",
    status: "Active Ledger"
  },
  {
    code: "02",
    title: "HUID & RFID Vault",
    detail: "Gross weight, net weight, stone caratage & barcode audit",
    status: "Real-Time"
  },
  {
    code: "03",
    title: "Karigar Job-Work",
    detail: "Metal issue, wastage tolerance & melting loss accounting",
    status: "Reconciled"
  },
  {
    code: "04",
    title: "Showroom POS & GST",
    detail: "Multi-store billing, old-gold exchange & scheme maturity",
    status: "Compliant"
  }
];

export function Home({ onDownloadBrochure }) {
  return (
    <div className="space-y-16 sm:space-y-20">
      <section
        aria-labelledby="home-heading"
        className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12"
      >
        <div className="space-y-6 lg:col-span-7">
          <Badge variant="gold">Jewellery ERP Suite</Badge>

          <h1
            id="home-heading"
            className="text-3xl font-semibold leading-[1.12] tracking-tight text-[var(--text)] sm:text-4xl lg:text-[2.75rem]"
          >
            Modern Operations for Jewellery Manufacturers, Wholesalers &amp; Retailers
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
            Aurelia ERP unifies gold rate management, karigar job-work, RFID showroom inventory,
            hallmarking compliance, and multi-store billing in one platform.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild size="lg">
              <Link to="/product">
                <span>Explore Product</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link to="/pricing">View Pricing</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a
                href="/brochures/aurelia-erp-brochure.pdf"
                download="aurelia-erp-brochure.pdf"
                onClick={onDownloadBrochure}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Brochure (PDF)</span>
              </a>
            </Button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="dw-glass-panel rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--gold-border)] bg-[var(--gold-soft)] text-[var(--gold)]">
                  <Gem className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold tracking-tight text-[var(--text)]">
                    Aurelia Operations Console
                  </p>
                  <p className="text-[11px] text-[var(--muted)]">
                    Single-source bullion &amp; showroom ledger
                  </p>
                </div>
              </div>
              <Badge variant="outline">V1 Suite</Badge>
            </div>

            <div className="mt-4 divide-y divide-[var(--border)]">
              {COMMAND_MODULES.map((item) => (
                <div
                  key={item.code}
                  className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 font-mono text-[11px] text-[var(--gold)]">
                      {item.code}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-[var(--text)]">{item.title}</p>
                      <p className="text-xs text-[var(--muted)]">{item.detail}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Core capabilities" className="space-y-6">
        <div className="flex flex-col justify-between gap-3 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-widest text-[var(--gold)]">
              Operational Architecture
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
              Built for high-value inventory precision
            </h2>
          </div>
          <Link
            to="/product"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text)] transition-colors hover:text-[var(--gold)]"
          >
            <span>Inspect all modules</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="flex flex-col justify-between lg:col-span-6">
            <CardHeader className="space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--gold-border)] bg-[var(--gold-soft)] text-[var(--gold)]">
                <ScanBarcode className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle className="text-lg">RFID &amp; Tagging Inventory</CardTitle>
              <p className="text-sm leading-relaxed text-[var(--muted)]">
                Track gross weight, net weight, stone caratage, and HUID barcodes across vaults and
                counters in real time.
              </p>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-5">
              <div className="rounded-lg bg-[var(--surface-2)] p-3">
                <p className="text-xs font-medium text-[var(--text)]">HUID Traceability</p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Piece-level hallmark &amp; caratage audit
                </p>
              </div>
              <div className="rounded-lg bg-[var(--surface-2)] p-3">
                <p className="text-xs font-medium text-[var(--text)]">Vault Reconciliation</p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Tray-by-tray RFID stock verification
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-5 lg:col-span-6">
            <Card>
              <CardHeader className="flex-row items-start gap-4 space-y-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]">
                  <Scale className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <CardTitle className="text-base">Karigar &amp; Order Accounting</CardTitle>
                  <p className="text-sm leading-relaxed text-[var(--muted)]">
                    Monitor metal issue, wastage tolerances, melting loss, and custom bridal order
                    delivery timelines.
                  </p>
                </div>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader className="flex-row items-start gap-4 space-y-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]">
                  <ReceiptText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <CardTitle className="text-base">Multi-Store POS &amp; GST</CardTitle>
                  <p className="text-sm leading-relaxed text-[var(--muted)]">
                    Generate GST-compliant invoices, old-gold exchange settlements, and daily
                    bullion reconciliations.
                  </p>
                </div>
              </CardHeader>
            </Card>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--gold)]">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ready for a tailored walkthrough?</span>
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-[var(--text)] sm:text-2xl">
              Evaluate Aurelia ERP against your showroom and manufacturing workflows
            </h2>
            <p className="text-sm text-[var(--muted)]">
              Review module specifications in our brochure or schedule a live specialist session.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center lg:flex-nowrap">
            <Button asChild variant="outline">
              <Link to="/contact">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Request Walkthrough</span>
              </Link>
            </Button>
            <Button asChild>
              <Link to="/pricing">Compare Plans</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
