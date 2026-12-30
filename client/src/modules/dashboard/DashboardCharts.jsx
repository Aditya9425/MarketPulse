import { BarChart3, Info } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { formatInrCurrency } from "./analytics.service.js";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
];

function formatMonthLabel(ym) {
  if (typeof ym !== "string") return "";
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return ym;
  const monthIdx = Number(match[2]) - 1;
  const label = MONTH_NAMES[monthIdx] ?? match[2];
  return `${label} ${match[1]}`;
}

function formatIndustryTick(label) {
  if (typeof label !== "string") return "";
  return label.length > 18 ? `${label.slice(0, 17).trimEnd()}…` : label;
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "var(--bg-secondary)",
  border: "1px solid var(--border-color)",
  borderRadius: "var(--radius-md)",
  color: "var(--text-primary)",
  fontSize: "0.82rem",
  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.25)"
};

const AXIS_TICK_STYLE = {
  fill: "var(--text-secondary)",
  fontSize: 12
};

const BAR_LABEL_STYLE = {
  fill: "var(--text-primary)",
  fontSize: 12,
  fontWeight: 500
};

function ChartEmptyState({ message }) {
  return (
    <div className="mp-empty-state" role="status" style={{ paddingBlock: "2rem" }}>
      <BarChart3 size={20} className="text-secondary" aria-hidden="true" />
      <p className="text-secondary mp-text-sm" style={{ margin: 0 }}>
        {message}
      </p>
    </div>
  );
}

function ChartCardHeader({ title, subtitle, infoText }) {
  return (
    <div className="mp-card-header">
      <div>
        <div className="mp-chart-title-row">
          <h3 className="mp-card-title">{title}</h3>
          {infoText && (
            <span className="mp-info-trigger" title={infoText} aria-label={infoText} tabIndex={0}>
              <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            </span>
          )}
        </div>
        <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
          {subtitle}
        </p>
      </div>
    </div>
  );
}

export default function DashboardCharts({ charts, basePath = "" }) {
  if (!charts) return null;

  const hasLeadsByStatus = Object.hasOwn(charts, "leadsByStatus");
  const hasCompaniesByIndustry = Object.hasOwn(charts, "companiesByIndustry");
  const hasMonthlyLeadGen = Object.hasOwn(charts, "monthlyLeadGeneration");
  const hasCampaignPerf = Object.hasOwn(charts, "campaignPerformance");
  const hasHighIntent = Object.hasOwn(charts, "highIntentCompanies");
  const hasSalesRepPerf = Object.hasOwn(charts, "salesRepPerformance");

  const leadsByStatusData = charts.leadsByStatus ?? [];
  const totalLeadsInStatusChart = leadsByStatusData.reduce(
    (sum, item) => sum + (item.count ?? 0),
    0
  );

  const companiesByIndustryData = charts.companiesByIndustry ?? [];
  const monthlyLeadData = (charts.monthlyLeadGeneration ?? []).map((item) => ({
    ...item,
    label: formatMonthLabel(item.month)
  }));
  const hasPositiveMonthlyLeads = monthlyLeadData.some((item) => (item.count ?? 0) > 0);
  const campaignPerfData = charts.campaignPerformance ?? [];
  const highIntentData = charts.highIntentCompanies ?? [];
  const salesRepData = charts.salesRepPerformance ?? [];

  return (
    <div className="mp-analytics-grid">
      {hasLeadsByStatus && (
        <section className="mp-card mp-chart-card" role="region" aria-label="Leads by Status chart">
          <ChartCardHeader
            title="Leads by Status"
            subtitle="Current pipeline distribution across all seven lead stages."
            infoText="Shows current lead counts grouped by pipeline stage within your scope."
          />
          {totalLeadsInStatusChart === 0 ? (
            <ChartEmptyState message="No leads found in your scope." />
          ) : (
            <div className="mp-chart-container">
              <ResponsiveContainer width="100%" height={272}>
                <BarChart
                  data={leadsByStatusData}
                  margin={{ top: 20, right: 14, left: -8, bottom: 26 }}
                >
                  <defs>
                    <linearGradient id="mpBarPrimary" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-bar-primary-start)" />
                      <stop offset="100%" stopColor="var(--chart-bar-primary-end)" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="var(--chart-grid-stroke)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="status"
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={52}
                    tick={{ ...AXIS_TICK_STYLE, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={AXIS_TICK_STYLE}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                  />
                  <Bar
                    dataKey="count"
                    name="Leads"
                    fill="url(#mpBarPrimary)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="count"
                      position="top"
                      style={BAR_LABEL_STYLE}
                      formatter={(val) => (val > 0 ? val : "")}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      {hasCompaniesByIndustry && (
        <section
          className="mp-card mp-chart-card"
          role="region"
          aria-label="Companies by Industry chart"
        >
          <ChartCardHeader
            title="Companies by Industry"
            subtitle="Active accounts grouped by industry classification."
            infoText="Distribution of active company accounts by industry vertical."
          />
          {companiesByIndustryData.length === 0 ? (
            <ChartEmptyState message="No companies available to categorize." />
          ) : (
            <div className="mp-chart-container">
              <ResponsiveContainer width="100%" height={272}>
                <BarChart
                  data={companiesByIndustryData}
                  margin={{ top: 20, right: 14, left: 22, bottom: 48 }}
                >
                  <defs>
                    <linearGradient id="mpBarSecondary" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-bar-secondary-start)" />
                      <stop offset="100%" stopColor="var(--chart-bar-secondary-end)" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="var(--chart-grid-stroke)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="industry"
                    interval={0}
                    angle={-30}
                    textAnchor="end"
                    height={72}
                    tickFormatter={formatIndustryTick}
                    tick={{ ...AXIS_TICK_STYLE, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={AXIS_TICK_STYLE}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                  />
                  <Bar
                    dataKey="count"
                    name="Companies"
                    fill="url(#mpBarSecondary)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      {hasMonthlyLeadGen && (
        <section
          className="mp-card mp-chart-card"
          role="region"
          aria-label="Monthly Lead Generation chart"
        >
          <ChartCardHeader
            title="Monthly Lead Generation"
            subtitle="Lead creation trend across the selected reporting months."
            infoText="Monthly count of newly created leads in the selected reporting window."
          />
          {monthlyLeadData.length === 0 ? (
            <ChartEmptyState message="No lead generation activity in this period." />
          ) : (
            <div className="mp-chart-container">
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart
                  data={monthlyLeadData}
                  margin={{ top: 12, right: 16, left: -16, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="mpAreaGreen" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={
                          hasPositiveMonthlyLeads
                            ? "var(--status-success)"
                            : "var(--text-secondary)"
                        }
                        stopOpacity={hasPositiveMonthlyLeads ? 0.24 : 0.08}
                      />
                      <stop
                        offset="100%"
                        stopColor={
                          hasPositiveMonthlyLeads
                            ? "var(--status-success)"
                            : "var(--text-secondary)"
                        }
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="var(--chart-grid-stroke)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis dataKey="label" tick={AXIS_TICK_STYLE} axisLine={false} tickLine={false} />
                  <YAxis
                    allowDecimals={false}
                    tick={AXIS_TICK_STYLE}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="count"
                    name="Leads Created"
                    stroke="var(--chart-line-stroke)"
                    strokeWidth={2}
                    fill="url(#mpAreaGreen)"
                    dot={{
                      r: 4,
                      fill: "var(--chart-line-stroke)",
                      strokeWidth: 0
                    }}
                    activeDot={{
                      r: 5,
                      fill: hasPositiveMonthlyLeads
                        ? "var(--status-success)"
                        : "var(--chart-line-stroke)",
                      strokeWidth: 0
                    }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      {hasHighIntent && (
        <section
          className="mp-card mp-chart-card"
          role="region"
          aria-label="High-Intent Companies chart"
        >
          <ChartCardHeader
            title="High-Intent Companies"
            subtitle="Top accounts scoring 70 or higher in buying intent."
            infoText="Accounts with buying-intent scores of 70 or above, ranked by score."
          />
          {highIntentData.length === 0 ? (
            <ChartEmptyState message="No high-intent companies (score ≥ 70) yet." />
          ) : (
            <div className="mp-stack">
              <div className="mp-chart-container">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart
                    data={highIntentData}
                    layout="vertical"
                    margin={{ top: 8, right: 32, left: 8, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="mpBarHorizontal" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="var(--chart-bar-secondary-end)" />
                        <stop offset="100%" stopColor="var(--chart-bar-primary-start)" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      stroke="var(--chart-grid-stroke)"
                      strokeDasharray="3 3"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tick={AXIS_TICK_STYLE}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={120}
                      tick={AXIS_TICK_STYLE}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                    />
                    <Bar
                      dataKey="intentScore"
                      name="Intent Score"
                      fill="url(#mpBarHorizontal)"
                      radius={[0, 6, 6, 0]}
                      barSize={28}
                      isAnimationActive={false}
                    >
                      <LabelList dataKey="intentScore" position="right" style={BAR_LABEL_STYLE} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="mp-compact-list" aria-label="High-intent company links">
                {highIntentData.map((company) => (
                  <li key={company._id} className="mp-compact-list-item">
                    <Link to={`${basePath}/companies/${company._id}`} className="mp-link">
                      {company.name}
                    </Link>
                    <span className="mp-badge">{company.intentScore}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {hasCampaignPerf && (
        <section
          className="mp-card mp-chart-card mp-chart-card-wide"
          role="region"
          aria-label="Campaign Performance chart"
        >
          <ChartCardHeader
            title="Campaign Performance"
            subtitle="Active and completed campaigns attributed via ANA-02 association windows."
            infoText="Attributed and converted leads per active or completed marketing campaign."
          />
          {campaignPerfData.length === 0 ? (
            <ChartEmptyState message="No active or completed campaigns to analyze." />
          ) : (
            <div className="mp-stack">
              <div className="mp-chart-container">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart
                    data={campaignPerfData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="var(--chart-grid-stroke)"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={AXIS_TICK_STYLE}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={AXIS_TICK_STYLE}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                    />
                    <Legend />
                    <Bar
                      dataKey="eligibleLeadsCreated"
                      name="Attributed Leads"
                      fill="var(--chart-bar-secondary-start)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="convertedLeads"
                      name="Converted Leads"
                      fill="var(--status-success)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mp-table-wrap">
                <table className="mp-table">
                  <thead>
                    <tr>
                      <th>Campaign</th>
                      <th>Status</th>
                      <th>Targeted</th>
                      <th>Enquiries</th>
                      <th>Leads</th>
                      <th>Converted</th>
                      <th>Conversion Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaignPerfData.map((camp) => (
                      <tr key={camp.campaignId}>
                        <td>
                          <Link to={`${basePath}/campaigns/${camp.campaignId}`} className="mp-link">
                            <strong>{camp.name}</strong>
                          </Link>
                        </td>
                        <td>
                          <span className="mp-badge">{camp.status}</span>
                        </td>
                        <td>{camp.targetedCompanies}</td>
                        <td>{camp.enquiriesCount}</td>
                        <td>{camp.eligibleLeadsCreated}</td>
                        <td>{camp.convertedLeads}</td>
                        <td>{camp.conversionRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {hasSalesRepPerf && (
        <section
          className="mp-card mp-chart-card mp-chart-card-wide"
          role="region"
          aria-label="Sales Representative Performance chart"
        >
          <ChartCardHeader
            title="Sales Representative Performance"
            subtitle="Workload, ANA-01 cohort conversion, and open INR pipeline by representative."
            infoText="Lead workload, cohort conversions, and open INR pipeline per sales representative."
          />
          {salesRepData.length === 0 ? (
            <ChartEmptyState message="No sales representative lead data available." />
          ) : (
            <div className="mp-stack">
              <div className="mp-chart-container">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart
                    data={salesRepData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="var(--chart-grid-stroke)"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={AXIS_TICK_STYLE}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={AXIS_TICK_STYLE}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                    />
                    <Legend />
                    <Bar
                      dataKey="totalLeads"
                      name="Total Leads"
                      fill="var(--chart-bar-primary-start)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="openLeads"
                      name="Open Leads"
                      fill="var(--chart-bar-secondary-end)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="convertedLeads"
                      name="Converted Leads"
                      fill="var(--status-success)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mp-table-wrap">
                <table className="mp-table">
                  <thead>
                    <tr>
                      <th>Representative</th>
                      <th>Total Leads</th>
                      <th>Open Leads</th>
                      <th>Converted Leads</th>
                      <th>Conversion Rate</th>
                      <th>Open Pipeline (INR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesRepData.map((rep) => (
                      <tr key={rep.repId}>
                        <td>
                          <strong>{rep.name}</strong>
                          {rep.isActive === false && (
                            <span className="mp-badge" style={{ marginLeft: "0.5rem" }}>
                              Inactive
                            </span>
                          )}
                        </td>
                        <td>{rep.totalLeads}</td>
                        <td>{rep.openLeads}</td>
                        <td>{rep.convertedLeads}</td>
                        <td>{rep.conversionRate}%</td>
                        <td>{formatInrCurrency(rep.openPipelineValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
