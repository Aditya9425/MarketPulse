import { ArrowRight, Check, Download } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from "../components/ui/card.jsx";

export function Pricing({ onDownloadBrochure }) {
  return (
    <div className="space-y-12">
      <section aria-labelledby="pricing-heading" className="max-w-3xl space-y-4">
        <Badge variant="gold">Deployment Tiers</Badge>
        <h1
          id="pricing-heading"
          className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl"
        >
          Transparent Plans for Growing Jewellers
        </h1>
        <p className="text-base leading-relaxed text-[var(--muted)] sm:text-lg">
          Choose a deployment tier aligned with your showroom count, karigar workflows, and RFID
          audit requirements.
        </p>
      </section>

      <section aria-label="Pricing tiers" className="grid gap-6 lg:grid-cols-3">
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="space-y-2">
              <CardTitle className="text-lg">Boutique</CardTitle>
              <div className="pt-1">
                <p className="text-3xl font-semibold tracking-tight text-[var(--text)]">
                  ₹14,999 <span className="text-sm font-normal text-[var(--muted)]">/ month</span>
                </p>
              </div>
              <CardDescription>
                Up to 2 showrooms, POS billing, barcode tagging, and GST.
              </CardDescription>
            </CardHeader>
            <CardContent className="border-t border-[var(--border)] pt-5">
              <ul className="space-y-2.5 text-sm text-[var(--muted)]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>Up to 2 retail showrooms</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>POS billing &amp; barcode tagging</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>GST-compliant invoicing</span>
                </li>
              </ul>
            </CardContent>
          </div>
          <CardFooter>
            <Button asChild variant="secondary" className="w-full">
              <Link to="/contact">
                <span>Book Boutique Demo</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col justify-between border-[var(--gold-border)] ring-1 ring-[var(--gold-border)]">
          <div>
            <CardHeader className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-lg">Enterprise</CardTitle>
                <Badge variant="gold">Recommended</Badge>
              </div>
              <div className="pt-1">
                <p className="text-3xl font-semibold tracking-tight text-[var(--text)]">
                  ₹34,999 <span className="text-sm font-normal text-[var(--muted)]">/ month</span>
                </p>
              </div>
              <CardDescription>
                Up to 10 showrooms, karigar manufacturing, RFID stock audit, and bullion hedging.
              </CardDescription>
            </CardHeader>
            <CardContent className="border-t border-[var(--border)] pt-5">
              <ul className="space-y-2.5 text-sm text-[var(--text)]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>Up to 10 showrooms</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>Karigar manufacturing &amp; wastage ledger</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>RFID stock audit &amp; bullion hedging</span>
                </li>
              </ul>
            </CardContent>
          </div>
          <CardFooter>
            <Button asChild className="w-full">
              <Link to="/contact">
                <span>Book Enterprise Demo</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="space-y-2">
              <CardTitle className="text-lg">Multi-Region Group</CardTitle>
              <div className="pt-1">
                <p className="text-3xl font-semibold tracking-tight text-[var(--text)]">Custom</p>
              </div>
              <CardDescription>
                Unlimited branches, dedicated onboarding, and custom ERP reporting.
              </CardDescription>
            </CardHeader>
            <CardContent className="border-t border-[var(--border)] pt-5">
              <ul className="space-y-2.5 text-sm text-[var(--muted)]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>Unlimited branches &amp; vaults</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>Dedicated implementation onboarding</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                  <span>Custom ERP financial reporting</span>
                </li>
              </ul>
            </CardContent>
          </div>
          <CardFooter>
            <Button asChild variant="outline" className="w-full">
              <a
                href="/brochures/aurelia-erp-brochure.pdf"
                download="aurelia-erp-brochure.pdf"
                onClick={onDownloadBrochure}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Pricing Brochure</span>
              </a>
            </Button>
          </CardFooter>
        </Card>
      </section>
    </div>
  );
}
