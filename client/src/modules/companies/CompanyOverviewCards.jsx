import { Briefcase, Building2, Target, User } from "lucide-react";

export function CompanyOverviewCards({ companies = [], totalCount = 0 }) {
  const highIntentCount = companies.filter((c) => Number(c.intentScore ?? 0) >= 70).length;
  const prospectCount = companies.filter((c) => c.status === "Prospect").length;
  const assignedCount = companies.filter((c) => Boolean(c.assignedTo)).length;

  const cards = [
    {
      key: "total",
      label: "Total Companies",
      value: totalCount,
      icon: Building2
    },
    {
      key: "highIntent",
      label: "High-Intent (≥ 70)",
      value: highIntentCount,
      icon: Target
    },
    {
      key: "prospects",
      label: "Prospects",
      value: prospectCount,
      icon: Briefcase
    },
    {
      key: "assigned",
      label: "Assigned Accounts",
      value: assignedCount,
      icon: User
    }
  ];

  return (
    <section className="mp-co-kpi-grid" aria-label="Company overview metrics">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <article key={card.key} className="mp-co-kpi-card">
            <div className="mp-co-kpi-icon" aria-hidden="true">
              <Icon size={20} strokeWidth={1.75} />
            </div>
            <div className="mp-co-kpi-meta">
              <p className="mp-co-kpi-value">{Number(card.value).toLocaleString("en-IN")}</p>
              <p className="mp-co-kpi-label">{card.label}</p>
            </div>
          </article>
        );
      })}
    </section>
  );
}
