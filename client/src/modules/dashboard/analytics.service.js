import api from "../../services/api.js";

function cleanParams(params = {}) {
  const cleaned = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

/**
 * Format an INR amount using Indian numbering conventions.
 * @param {number} amount
 * @returns {string}
 */
export function formatInrCurrency(amount) {
  const numeric = Number(amount ?? 0);
  if (Number.isNaN(numeric)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(numeric);
}

/**
 * Fetch Phase 8 Overview KPIs (GET /api/v1/analytics/overview).
 */
export async function getAnalyticsOverview({ from, to, signal } = {}) {
  const response = await api.get("/analytics/overview", {
    params: cleanParams({ from, to }),
    signal
  });
  return response.data.data;
}

/**
 * Fetch Phase 8 Analytics Charts (GET /api/v1/analytics/charts).
 */
export async function getAnalyticsCharts({ from, to, highIntentLimit, signal } = {}) {
  const response = await api.get("/analytics/charts", {
    params: cleanParams({ from, to, highIntentLimit }),
    signal
  });
  return response.data.data;
}
