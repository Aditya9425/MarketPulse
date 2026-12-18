export function IntentBadge({ score = 0, classification = "Low" }) {
  let badgeClass = "mp-intent-pill mp-intent-pill-low";
  if (classification === "High") {
    badgeClass = "mp-intent-pill mp-intent-pill-high";
  } else if (classification === "Medium") {
    badgeClass = "mp-intent-pill mp-intent-pill-medium";
  }

  return (
    <span className={badgeClass} aria-label={`Buying intent ${score} (${classification})`}>
      {score} · {classification}
    </span>
  );
}
