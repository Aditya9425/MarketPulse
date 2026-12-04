import { Link } from "react-router-dom";

export function UnauthorizedPage() {
  return (
    <section className="mp-card" role="alert" aria-labelledby="unauthorized-heading">
      <h2 id="unauthorized-heading" className="mp-page-title">
        Access Denied (403)
      </h2>
      <p className="text-secondary">
        Your current role does not have permission to view this page.
      </p>
      <Link to="/dashboard" className="mp-btn">
        Back to Dashboard
      </Link>
    </section>
  );
}
