import { ShieldCheck } from "lucide-react";
import { Button } from "./ui/button.jsx";

export function ConsentBanner({ visible, onAccept, onDecline }) {
  if (!visible) return null;

  return (
    <aside
      role="region"
      aria-label="Tracking privacy notice"
      className="fixed inset-x-0 bottom-4 z-40 mx-auto max-w-5xl px-4 sm:px-6"
    >
      <div className="dw-glass-panel flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--gold-border)] bg-[var(--gold-soft)] text-[var(--gold)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[var(--text)]">
              Privacy &amp; Activity Tracking Notice
            </p>
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              Aurelia ERP uses pseudonymous browsing identifiers (no fingerprinting or personal data
              in page events) to measure product interest. Contact form enquiries are processed
              separately.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 self-end sm:self-center">
          <Button type="button" variant="outline" size="sm" onClick={onDecline}>
            Decline
          </Button>
          <Button type="button" variant="default" size="sm" onClick={onAccept}>
            Accept Tracking
          </Button>
        </div>
      </div>
    </aside>
  );
}
