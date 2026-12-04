export function LoadingState({ message = "Loading..." }) {
  return (
    <div className="mp-state-box" role="status" aria-live="polite">
      <p>{message}</p>
    </div>
  );
}
