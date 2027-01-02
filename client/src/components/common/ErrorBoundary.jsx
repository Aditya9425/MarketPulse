import { Component } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

/**
 * Application-level React ErrorBoundary.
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
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2rem"
          }}
        >
          <div
            className="mp-state-box mp-state-error"
            style={{ maxWidth: "30rem", width: "100%", textAlign: "center" }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem"
              }}
            >
              <AlertCircle size={18} aria-hidden="true" />
              <strong>Something went wrong</strong>
            </div>
            <p className="text-secondary" style={{ margin: 0 }}>
              The application encountered an unexpected display error. Reload the page to continue.
            </p>
            <div>
              <button type="button" className="mp-btn mp-btn-primary" onClick={this.handleReload}>
                <RefreshCw size={16} aria-hidden="true" />
                <span>Reload page</span>
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
