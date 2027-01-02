import { Component } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

/**
 * Application-level React ErrorBoundary for the Aurelia ERP demo website.
 * Catches synchronous errors thrown during React rendering, lifecycle methods,
 * and child constructors. Does NOT catch network errors, event-handler exceptions,
 * or asynchronous promise rejections outside the React render tree.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Intentionally suppress raw stack traces or sensitive error details in UI.
  }

  handleReload = () => {
    this.setState({ hasError: false });
    if (typeof this.props.onReset === "function") {
      this.props.onReset();
      return;
    }
    if (typeof window !== "undefined" && typeof window.location?.reload === "function") {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-6 py-12 text-[var(--text)]"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
            <div className="mb-2 flex items-center justify-center gap-2 font-semibold">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
              <span>Something went wrong</span>
            </div>
            <p className="mb-5 text-sm text-[var(--muted)]">
              The page encountered an unexpected display error. Reload to continue.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--text)] px-4 py-2 text-sm font-medium text-[var(--bg)] hover:opacity-90"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload page</span>
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
