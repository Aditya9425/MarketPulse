const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Protect against spreadsheet formula injection (CSV injection) and escape RFC 4180 characters.
 */
function sanitizeAndEscapeCsvCell(value) {
  let str = value === null || value === undefined ? "" : String(value);
  if (FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildContactsCsv(contacts = []) {
  const seenIds = new Set();
  const uniqueContacts = [];
  for (const contact of contacts) {
    if (!contact?._id || seenIds.has(contact._id)) continue;
    seenIds.add(contact._id);
    uniqueContacts.push(contact);
  }

  const headers = [
    "Contact ID",
    "Name",
    "Email",
    "Phone",
    "Designation",
    "Company",
    "Created Date",
    "Archived Status"
  ];

  const rows = uniqueContacts.map((contact) => {
    const fullName = [contact.firstName, contact.lastName].filter(Boolean).join(" ").trim();
    const companyName = contact.companyId?.name || "";
    const createdDate = contact.createdAt
      ? new Date(contact.createdAt).toISOString().slice(0, 10)
      : "";
    const archivedStatus = contact.archivedAt ? "Archived" : "Active";

    return [
      contact._id ?? "",
      fullName,
      contact.email ?? "",
      contact.phone ?? "",
      contact.designation ?? "",
      companyName,
      createdDate,
      archivedStatus
    ];
  });

  return [headers, ...rows].map((row) => row.map(sanitizeAndEscapeCsvCell).join(",")).join("\r\n");
}

export function downloadContactsCsv(contacts = []) {
  const csv = buildContactsCsv(contacts);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", "marketpulse-selected-contacts.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
