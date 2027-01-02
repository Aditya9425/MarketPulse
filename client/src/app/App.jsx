import { BrowserRouter } from "react-router-dom";
import { ErrorBoundary } from "../components/common/ErrorBoundary.jsx";
import { AuthProvider } from "./providers/AuthProvider.jsx";
import { DemoAuthProvider } from "./providers/DemoAuthProvider.jsx";
import { ThemeProvider } from "./providers/ThemeProvider.jsx";
import { AppRoutes } from "./router.jsx";

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <DemoAuthProvider>
              <AppRoutes />
            </DemoAuthProvider>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
