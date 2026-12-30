import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Lock, Send } from "lucide-react";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card.jsx";
import { Input } from "../components/ui/input.jsx";
import { Label } from "../components/ui/label.jsx";
import { Textarea } from "../components/ui/textarea.jsx";
import { submitEnquiry } from "../tracking/tracker.js";

const TURNSTILE_SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

const INITIAL_FORM = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  designation: "",
  companyName: "",
  companyWebsite: "",
  message: ""
};

function createSubmissionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `evt_${crypto.randomUUID()}`;
  }
  return `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function Contact({ consentStatus, demoMode = false }) {
  const turnstileSiteKey = demoMode ? "" : import.meta.env?.VITE_TURNSTILE_SITE_KEY || "";
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successInfo, setSuccessInfo] = useState(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const pendingEventIdRef = useRef(createSubmissionId());
  const turnstileContainerRef = useRef(null);
  const turnstileWidgetIdRef = useRef(null);

  useEffect(() => {
    if (!turnstileSiteKey || typeof document === "undefined") {
      return undefined;
    }

    let cancelled = false;
    const renderWidget = () => {
      if (
        cancelled ||
        !turnstileContainerRef.current ||
        !window.turnstile ||
        turnstileWidgetIdRef.current !== null
      ) {
        return;
      }
      turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: turnstileSiteKey,
        action: "enquiry_submit",
        callback: (token) => setTurnstileToken(token),
        "expired-callback": () => setTurnstileToken(""),
        "error-callback": () => setTurnstileToken("")
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      let script = document.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = TURNSTILE_SCRIPT_URL;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderWidget);
      return () => {
        cancelled = true;
        script.removeEventListener("load", renderWidget);
      };
    }

    return () => {
      cancelled = true;
      if (window.turnstile && turnstileWidgetIdRef.current !== null) {
        window.turnstile.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [turnstileSiteKey]);

  const resetTurnstile = () => {
    setTurnstileToken("");
    if (
      typeof window !== "undefined" &&
      window.turnstile &&
      turnstileWidgetIdRef.current !== null
    ) {
      window.turnstile.reset(turnstileWidgetIdRef.current);
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccessInfo(null);

    if (demoMode) {
      setError("Enquiry submission is disabled in demo mode so no production records are created.");
      return;
    }

    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.email.trim() ||
      !form.companyName.trim() ||
      !form.message.trim()
    ) {
      setError("Please fill in all required fields.");
      return;
    }

    if (turnstileSiteKey && !turnstileToken) {
      setError("Please complete the verification check before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitEnquiry(form, {
        eventId: pendingEventIdRef.current,
        turnstileToken
      });

      if (!result.ok) {
        if (result.status === 403 || result.status === 400) {
          resetTurnstile();
        }
        setError(result.body?.error?.message || "Unable to submit enquiry. Please try again.");
        return;
      }

      setSuccessInfo(result.body?.data || { eventId: pendingEventIdRef.current });
      setForm(INITIAL_FORM);
      pendingEventIdRef.current = createSubmissionId();
      resetTurnstile();
    } catch {
      setError("Network error while submitting your enquiry. You can retry safely.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
      <section aria-labelledby="contact-heading" className="space-y-6 lg:col-span-5">
        <Badge variant="gold">Specialist Consultation</Badge>
        <h1
          id="contact-heading"
          className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl"
        >
          Request an Aurelia ERP Demonstration
        </h1>
        <p className="text-base leading-relaxed text-[var(--muted)]">
          Share your showroom or manufacturing requirements. Our product specialists will reach out
          with a tailored walkthrough.
        </p>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text)]">
            <Lock className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
            <span>Independent Enquiry Processing</span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--muted)]">
            Contact enquiry submission is processed independently of anonymous browsing tracking (
            {consentStatus === "granted" ? "browsing tracking active" : "browsing tracking off"}).
          </p>
        </div>

        <ul className="space-y-3 text-sm text-[var(--muted)]">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]"
              aria-hidden="true"
            />
            <span>Live walkthrough of HUID, RFID vault, and karigar ledgers</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]"
              aria-hidden="true"
            />
            <span>Multi-store GST billing &amp; old-gold exchange demonstration</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]"
              aria-hidden="true"
            />
            <span>Safe retry handling with automatic duplicate protection</span>
          </li>
        </ul>
      </section>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="text-lg">Demonstration Request Form</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {demoMode && (
            <div
              role="status"
              className="rounded-lg border border-[var(--gold-border)] bg-[var(--gold-soft)] px-4 py-3 text-sm text-[var(--text)]"
            >
              <strong>Demo Mode:</strong> Enquiry submission is disabled in this preview so no
              production CRM or tracking records are created.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger-text)]"
            >
              {error}
            </div>
          )}

          {successInfo && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)] p-4 text-[var(--success-text)]"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold leading-snug">
                  Enquiry submitted successfully!
                </p>
                <p className="text-xs leading-relaxed opacity-90">
                  Thank you for your interest in Aurelia ERP. Our team will get in touch with you
                  shortly.
                </p>
              </div>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="contact-firstName">First Name *</Label>
                <Input
                  id="contact-firstName"
                  type="text"
                  name="firstName"
                  value={form.firstName}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-lastName">Last Name *</Label>
                <Input
                  id="contact-lastName"
                  type="text"
                  name="lastName"
                  value={form.lastName}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-email">Work Email *</Label>
                <Input
                  id="contact-email"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-phone">Phone</Label>
                <Input
                  id="contact-phone"
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-designation">Designation</Label>
                <Input
                  id="contact-designation"
                  type="text"
                  name="designation"
                  value={form.designation}
                  onChange={handleChange}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact-companyName">Company Name *</Label>
                <Input
                  id="contact-companyName"
                  type="text"
                  name="companyName"
                  value={form.companyName}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="contact-companyWebsite">Company Website</Label>
                <Input
                  id="contact-companyWebsite"
                  type="url"
                  name="companyWebsite"
                  placeholder="https://example.com"
                  value={form.companyWebsite}
                  onChange={handleChange}
                />
              </div>

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="contact-message">Enquiry Details *</Label>
                <Textarea
                  id="contact-message"
                  name="message"
                  rows={4}
                  value={form.message}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            {turnstileSiteKey && (
              <div className="pt-1">
                <div ref={turnstileContainerRef} data-testid="turnstile-widget" />
              </div>
            )}

            <div className="flex items-center justify-end pt-1">
              <Button type="submit" size="lg" disabled={submitting || demoMode}>
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>
                  {demoMode
                    ? "Disabled in Demo Mode"
                    : submitting
                      ? "Submitting..."
                      : "Submit Enquiry"}
                </span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
