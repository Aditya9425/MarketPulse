export function MarketPulseMark({ size = 24, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="13" width="4" height="8" rx="1.2" fill="currentColor" />
      <rect x="10" y="8" width="4" height="13" rx="1.2" fill="currentColor" />
      <rect x="17" y="3" width="4" height="18" rx="1.2" fill="currentColor" />
    </svg>
  );
}
