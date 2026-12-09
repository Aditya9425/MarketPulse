import { Moon, Sun } from "lucide-react";
import { useDemoTheme } from "../hooks/useDemoTheme.js";
import { Button } from "./ui/button.jsx";

export function ThemeToggle() {
  const { theme, toggleTheme } = useDemoTheme();
  const isDark = theme === "dark";
  const nextLabel = isDark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggleTheme}
      aria-label={nextLabel}
      aria-pressed={isDark}
      title={nextLabel}
      className="h-9 gap-1.5 rounded-full px-3 text-xs font-medium"
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
      )}
      <span>{isDark ? "Light" : "Dark"}</span>
    </Button>
  );
}
