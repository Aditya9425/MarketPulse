import { RotateCcw, Search } from "lucide-react";
import { COMPANY_SIZES, COMPANY_STATUSES } from "./companies.service.js";

export function CompanyFilters({
  search,
  industry,
  location,
  companySize,
  status,
  sortBy,
  sortOrder,
  onFilterChange,
  onResetFilters
}) {
  return (
    <section className="mp-co-filter-panel" aria-label="Company filters and sorting">
      <div className="mp-co-filter-row-1">
        <div className="mp-co-field mp-co-field-search">
          <label className="mp-co-label" htmlFor="companies-search">
            Search
          </label>
          <div className="mp-co-input-icon-wrap">
            <Search size={16} strokeWidth={1.75} className="mp-co-input-icon" aria-hidden="true" />
            <input
              id="companies-search"
              className="mp-co-input mp-co-input-with-icon"
              type="search"
              placeholder="Search companies, industry, website..."
              value={search}
              onChange={onFilterChange("search")}
            />
          </div>
        </div>

        <div className="mp-co-field">
          <label className="mp-co-label" htmlFor="companies-industry">
            Industry
          </label>
          <input
            id="companies-industry"
            className="mp-co-input"
            type="text"
            placeholder="All industries"
            value={industry}
            onChange={onFilterChange("industry")}
          />
        </div>

        <div className="mp-co-field">
          <label className="mp-co-label" htmlFor="companies-location">
            Location
          </label>
          <input
            id="companies-location"
            className="mp-co-input"
            type="text"
            placeholder="All locations"
            value={location}
            onChange={onFilterChange("location")}
          />
        </div>

        <div className="mp-co-field">
          <label className="mp-co-label" htmlFor="companies-size">
            Company Size
          </label>
          <select
            id="companies-size"
            className="mp-co-select"
            value={companySize}
            onChange={onFilterChange("companySize")}
          >
            <option value="">All sizes</option>
            {COMPANY_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        <div className="mp-co-field">
          <label className="mp-co-label" htmlFor="companies-status">
            Account Status
          </label>
          <select
            id="companies-status"
            className="mp-co-select"
            value={status}
            onChange={onFilterChange("status")}
          >
            <option value="">All statuses</option>
            {COMPANY_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mp-co-filter-row-2">
        <div className="mp-co-sort-group">
          <div className="mp-co-field mp-co-field-sort">
            <label className="mp-co-label" htmlFor="companies-sort-by">
              Sort By
            </label>
            <select
              id="companies-sort-by"
              className="mp-co-select"
              value={sortBy}
              onChange={onFilterChange("sortBy")}
            >
              <option value="createdAt">Created Date</option>
              <option value="intentScore">Intent Score</option>
              <option value="annualRevenue">Estimated Revenue</option>
              <option value="name">Company Name</option>
            </select>
          </div>

          <div className="mp-co-field mp-co-field-sort">
            <label className="mp-co-label" htmlFor="companies-sort-order">
              Order
            </label>
            <select
              id="companies-sort-order"
              className="mp-co-select"
              value={sortOrder}
              onChange={onFilterChange("sortOrder")}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>
        </div>

        <button type="button" className="mp-co-reset-btn" onClick={onResetFilters}>
          <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Reset Filters</span>
        </button>
      </div>
    </section>
  );
}
