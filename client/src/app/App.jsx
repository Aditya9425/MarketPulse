import { ThemeProvider } from "./providers/ThemeProvider.jsx";
import { ThemeToggle } from "../components/common/ThemeToggle.jsx";

export function App() {
  return (
    <ThemeProvider>
      <div className="mp-shell">
        <header className="mp-header">
          <div className="mp-brand">
            <h1 className="mp-brand-title">MarketPulse</h1>
            <p className="mp-brand-subtitle">B2B Sales &amp; Marketing Intelligence</p>
          </div>
          <ThemeToggle />
        </header>

        <main className="mp-main">
          <section className="mp-card" aria-labelledby="foundation-heading">
            <h2 id="foundation-heading" style={{ marginTop: 0 }}>
              Frontend Foundation Ready
            </h2>
            <p className="text-secondary" style={{ marginBottom: 0 }}>
              Application shell, design tokens, light/dark theme persistence, and centralized API
              client are initialized. Feature modules will be added in subsequent phases.
            </p>
          </section>
        </main>
      </div>
    </ThemeProvider>
  );
}

export default App;
