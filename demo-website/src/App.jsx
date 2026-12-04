export function App() {
  return (
    <div className="dw-shell">
      <header className="dw-header">
        <strong>Aurelia ERP</strong>
        <span style={{ color: "#64748b", fontSize: "0.875rem" }}>Jewellery ERP Suite</span>
      </header>

      <main className="dw-main">
        <section className="dw-card" aria-labelledby="demo-heading">
          <h1 id="demo-heading" style={{ marginTop: 0 }}>
            Jewellery ERP Demonstration Website
          </h1>
          <p style={{ marginBottom: 0, color: "#475569" }}>
            Foundation shell for the designated V1 jewellery ERP website. Product, pricing, about,
            contact, and tracking modules will be implemented in Phase 5.
          </p>
        </section>
      </main>

      <footer className="dw-footer">Aurelia ERP — Demonstration Website Foundation</footer>
    </div>
  );
}

export default App;
