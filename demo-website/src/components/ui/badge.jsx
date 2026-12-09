import { cva } from "class-variance-authority";
import { cn } from "../../lib/utils.js";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[var(--primary)] text-[var(--primary-text)]",
        secondary: "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]",
        outline: "border-[var(--border)] bg-transparent text-[var(--text)]",
        gold: "border-[var(--gold-border)] bg-[var(--gold-soft)] text-[var(--gold)]"
      }
    },
    defaultVariants: {
      variant: "secondary"
    }
  }
);

export function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
