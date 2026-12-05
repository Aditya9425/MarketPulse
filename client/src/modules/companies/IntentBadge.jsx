export function IntentBadge({ score = 0, classification = "Low" }) {
  let badgeClass = "mp-badge";
  if (classification === "High") {
    badgeClass = "mp-badge mp-badge-success";
  } else if (classification === "Medium") {
    badgeClass = "mp-badge mp-badge-warning";
  }

  return (
    <span className={badgeClass} aria-label={`Buying intent ${score} (${classification})`}>
      {score} · {classification}
    </span>
  );
}
