const STATUS_CLASS = {
  New: "mp-badge",
  Contacted: "mp-badge",
  Qualified: "mp-badge mp-badge-warning",
  Proposal: "mp-badge mp-badge-warning",
  Negotiation: "mp-badge mp-badge-warning",
  Converted: "mp-badge mp-badge-success",
  Lost: "mp-badge mp-badge-danger"
};

export function LeadStatusBadge({ status }) {
  const label = status || "New";
  return <span className={STATUS_CLASS[label] || "mp-badge"}>{label}</span>;
}
