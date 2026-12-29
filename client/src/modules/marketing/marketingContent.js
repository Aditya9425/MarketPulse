/**
 * Verified MarketPulse V1 marketing content.
 * Every feature, role, scoring rule, and lifecycle stage matches the actual implementation.
 */

export function getDemoWebsiteUrl() {
  const configured = import.meta.env.VITE_DEMO_WEBSITE_URL;
  if (typeof configured === "string" && configured.trim().length > 0) {
    try {
      const parsed = new URL(configured.trim());
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString().replace(/\/$/, "");
      }
    } catch {
      return null;
    }
  }
  return import.meta.env.DEV ? "http://localhost:5174" : null;
}

export const NAV_DROPDOWNS = Object.freeze([
  {
    id: "platform",
    label: "Platform",
    items: [
      {
        label: "Platform Overview",
        description: "Unified B2B customer, sales and marketing intelligence.",
        href: "#platform"
      },
      {
        label: "Product Showcase",
        description: "Explore Dashboard, Companies, Contacts, Leads and Campaigns.",
        href: "#product-showcase"
      },
      {
        label: "How MarketPulse Works",
        description: "From first website interaction to attributed opportunity.",
        href: "#how-it-works"
      }
    ]
  },
  {
    id: "features",
    label: "Features",
    items: [
      {
        label: "Intent Scoring",
        description: "Deterministic 0–100 scoring from tracked browsing events.",
        href: "#capabilities"
      },
      {
        label: "Lead Lifecycle",
        description: "Structured seven-stage pipeline with status history.",
        href: "#capabilities"
      },
      {
        label: "Campaign Attribution",
        description: "UTC association windows with cohort conversion tracking.",
        href: "#capabilities"
      }
    ]
  },
  {
    id: "solutions",
    label: "Solutions",
    items: [
      {
        label: "Sales Teams",
        description: "Prioritize high-intent accounts and track every deal stage.",
        href: "#platform"
      },
      {
        label: "Marketing Teams",
        description: "Target account segments and measure campaign outcomes.",
        href: "#capabilities"
      },
      {
        label: "Leadership & Admins",
        description: "Role-scoped dashboards, ownership rules and audit logs.",
        href: "#security"
      }
    ]
  }
]);

export const OVERVIEW_PILLARS = Object.freeze([
  {
    id: "customer",
    title: "Customer Intelligence",
    description: "Manage companies and contacts with complete activity context.",
    icon: "users",
    image: "/marketing/companies-dark.webp",
    alt: "MarketPulse Companies module displaying tracked jewellery ERP accounts, intent badges and ownership details."
  },
  {
    id: "sales",
    title: "Sales Intelligence",
    description: "Track leads, qualification and conversions across the lifecycle.",
    icon: "target",
    image: "/marketing/leads-dark.webp",
    alt: "MarketPulse Leads module displaying structured B2B opportunities, values and stage badges."
  },
  {
    id: "marketing",
    title: "Marketing Intelligence",
    description: "Run campaigns and measure attributed engagement and enquiries.",
    icon: "megaphone",
    image: "/marketing/campaigns-dark.webp",
    alt: "MarketPulse Campaigns module showing active outreach campaigns, industries and associated companies."
  },
  {
    id: "business",
    title: "Business Intelligence",
    description: "Turn customer, sales and campaign activity into actionable insights.",
    icon: "barChart",
    image: "/marketing/dashboard-dark.webp",
    alt: "MarketPulse executive dashboard displaying KPI metrics, leads by status and companies by industry."
  }
]);

export const SHOWCASE_MODULES = Object.freeze([
  {
    id: "dashboard",
    index: "01",
    label: "Dashboard",
    title: "Unified Dashboard",
    description:
      "Get a clear, role-scoped view of your business — from active companies and leads to campaign performance and open INR pipeline.",
    icon: "layoutGrid",
    image: "/marketing/dashboard-dark.webp",
    alt: "MarketPulse unified executive dashboard showing eight KPI cards and live Recharts breakdowns.",
    bullets: [
      "Key business metrics and date-range filters",
      "Role-scoped KPIs across Admin, Manager, Rep and Marketing",
      "Instant visibility into high-intent accounts (score ≥ 70)"
    ],
    ctaLabel: "Sign In to Dashboard"
  },
  {
    id: "companies",
    index: "02",
    label: "Companies",
    title: "Account Intelligence",
    description:
      "Organize prospect and customer accounts with intent scores, classification tiers, ownership assignment, bulk tools and CSV export.",
    icon: "building",
    image: "/marketing/companies-dark.webp",
    alt: "MarketPulse Companies directory listing accounts with intent scores, size tiers and assigned reps.",
    bullets: [
      "Filter by intent tier, size, status and assigned owner",
      "Full activity timeline and linked campaign history",
      "Safe archive, restore and bulk assignment actions"
    ],
    ctaLabel: "Explore Account Tracking"
  },
  {
    id: "contacts",
    index: "03",
    label: "Contacts",
    title: "Decision-Maker Directory",
    description:
      "Connect every stakeholder to the right company account so website enquiries match reliably to verified CRM records.",
    icon: "contact",
    image: "/marketing/contacts-dark.webp",
    alt: "MarketPulse Contacts view displaying verified buyer contacts linked to B2B company accounts.",
    bullets: [
      "Company-linked contacts with contact verification",
      "Fast search, pagination and CSV export",
      "Bulk company association workflows"
    ],
    ctaLabel: "See Contact Workflows"
  },
  {
    id: "leads",
    index: "04",
    label: "Leads",
    title: "Structured Lead Lifecycle",
    description:
      "Move opportunities cleanly from New through Converted with enforced transition rules, notes, follow-up dates and ownership control.",
    icon: "trendingUp",
    image: "/marketing/leads-dark.webp",
    alt: "MarketPulse Leads pipeline displaying active opportunities, INR values and lifecycle statuses.",
    bullets: [
      "Enforced seven-stage transition state machine",
      "Chronological status history and internal notes",
      "Prevents duplicate open leads per contact and account"
    ],
    ctaLabel: "See Lead Management"
  },
  {
    id: "campaigns",
    index: "05",
    label: "Campaigns",
    title: "Targeted Campaigns",
    description:
      "Plan industry-specific outreach, manage targeted company audiences and evaluate attributed enquiries and lead conversions.",
    icon: "megaphone",
    image: "/marketing/campaigns-dark.webp",
    alt: "MarketPulse Campaigns list showing outreach status, target criteria and associated account counts.",
    bullets: [
      "Target companies by industry, size and minimum intent score",
      "Dedicated audience add/remove management",
      "UTC window-based attribution analytics"
    ],
    ctaLabel: "See Attribution Model"
  },
  {
    id: "analytics",
    index: "06",
    label: "Analytics",
    title: "Actionable Business Analytics",
    description:
      "Track monthly lead generation, high-intent accounts, campaign performance and sales representative output directly inside MarketPulse.",
    icon: "barChart",
    image: "/marketing/analytics-dark.webp",
    alt: "MarketPulse Analytics charts showing monthly lead generation, high-intent accounts and rep performance.",
    bullets: [
      "Six Recharts visualizations scoped in MongoDB aggregations",
      "Business-timezone reporting anchored to Asia/Kolkata",
      "Cohort conversion rates with INR pipeline rollups"
    ],
    ctaLabel: "View Platform Security"
  }
]);

export const WORKFLOW_STAGES = Object.freeze([
  {
    id: "track",
    step: "01",
    title: "Track Website Activity",
    summary: "Capture consent-gated visits, brochure downloads and enquiries from Aurelia ERP.",
    detail:
      "Validated tracking events arrive with visitor and session identifiers, idempotent event IDs, origin checks and site-key verification.",
    image: "/marketing/aurelia-erp-dark.webp",
    alt: "Aurelia ERP website where MarketPulse captures consent-gated visits, brochure downloads and enquiries.",
    tags: ["Consent-Gated", "Idempotent Ingestion", "Origin Validated"]
  },
  {
    id: "score",
    step: "02",
    title: "Score Intent",
    summary: "Turn verified website engagement into a deterministic 0–100 intent score.",
    detail:
      "Rule-based weights award points per action — pricing visit (+20), brochure download (+15), contact enquiry (+30), repeated visit (+10 within 24h) — capped at 100.",
    image: "/marketing/companies-dark.webp",
    alt: "MarketPulse Companies directory showing deterministic buying-intent scores and Low, Medium and High tiers.",
    tags: ["Deterministic Rules", "0–100 Cap", "Low / Medium / High"]
  },
  {
    id: "leads",
    step: "03",
    title: "Manage Leads",
    summary: "Organize, qualify and move opportunities across a governed sales lifecycle.",
    detail:
      "Matched enquiries link cleanly to CRM accounts and flow through New, Contacted, Qualified, Proposal, Negotiation, Converted or Lost.",
    image: "/marketing/leads-dark.webp",
    alt: "MarketPulse Leads view showing structured B2B opportunities, assigned reps and stage badges.",
    tags: ["7 Lifecycle Stages", "Owner Assignment", "Notes & History"]
  },
  {
    id: "attribution",
    step: "04",
    title: "Campaign Attribution",
    summary: "Measure outreach impact using exact company association windows.",
    detail:
      "Enquiries, attributed leads and cohort conversion rates are aggregated across UTC targetedAt windows inside each campaign detail view.",
    image: "/marketing/campaign-analytics-dark.webp",
    alt: "MarketPulse Campaign Analytics (ANA-02) displaying attributed enquiries, eligible leads and cohort conversion rate.",
    tags: ["UTC Windows", "Cohort Conversions", "Targeted Audience"]
  }
]);

export const SCORING_WEIGHTS = Object.freeze([
  { label: "Homepage", points: 5 },
  { label: "Product", points: 10 },
  { label: "Repeat", points: 10 },
  { label: "Brochure", points: 15 },
  { label: "Pricing", points: 20 },
  { label: "Enquiry", points: 30 }
]);

export const SECURITY_CARDS = Object.freeze([
  {
    id: "rbac",
    title: "Role-Based Access (RBAC)",
    description:
      "Controlled permissions across Admin, Sales Manager, Sales Representative and Marketing Manager roles.",
    icon: "users"
  },
  {
    id: "ownership",
    title: "Data Ownership",
    description:
      "Backend-enforced company, contact, lead and campaign scoping based on role and reporting manager.",
    icon: "layers"
  },
  {
    id: "audit",
    title: "Audit Logs",
    description:
      "Immutable, sanitized records of account invitations, role changes, sign-ins and password events.",
    icon: "fileText"
  },
  {
    id: "design",
    title: "Security by Design",
    description:
      "HTTP-only JWT cookies, bcrypt hashing, CSRF double-submit tokens, Zod validation and rate limiting.",
    icon: "shield"
  }
]);

export const DEMO_HIGHLIGHTS = Object.freeze([
  {
    title: "Live Tracked Website",
    description: "Browse Aurelia ERP pages and trigger consent-gated activity events.",
    icon: "play"
  },
  {
    title: "Real Event Pipeline",
    description: "Browsing visits, brochure downloads and enquiries feed the MarketPulse API.",
    icon: "layers"
  },
  {
    title: "Invitation-Only App",
    description: "MarketPulse protects workspace data behind authenticated, role-scoped access.",
    icon: "shield"
  },
  {
    title: "Verified V1 Workflows",
    description: "Every module shown reflects production-ready MarketPulse capabilities.",
    icon: "checkCircle"
  }
]);
