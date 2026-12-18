function escapeCsvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatLocationForCsv(location) {
  if (!location) return "";
  return [location.city, location.state, location.country].filter(Boolean).join(", ");
}

function formatRepForCsv(assignedTo) {
  if (!assignedTo) return "Unassigned";
  if (typeof assignedTo === "string") return assignedTo;
  const name = [assignedTo.firstName, assignedTo.lastName].filter(Boolean).join(" ").trim();
  return name || assignedTo.email || "Assigned";
}

export function buildCompaniesCsv(companies = []) {
  const headers = [
    "Company Name",
    "Industry",
    "Location",
    "Size",
    "Account Status",
    "Buying Intent Score",
    "Buying Intent Classification",
    "Assigned Rep",
    "Website",
    "Created Date"
  ];

  const rows = companies.map((company) => [
    company.name ?? "",
    company.industry ?? "",
    formatLocationForCsv(company.location),
    company.companySize ?? "",
    company.status ?? "",
    company.intentScore ?? 0,
    company.intentClassification ?? "Low",
    formatRepForCsv(company.assignedTo),
    company.website ?? "",
    company.createdAt ? new Date(company.createdAt).toISOString().slice(0, 10) : ""
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

export function downloadCompaniesCsv(companies = []) {
  const csv = buildCompaniesCsv(companies);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `marketpulse-companies-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
