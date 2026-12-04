import { useCallback, useEffect, useMemo, useState } from "react";
import { ThemeContext } from "../../context/ThemeContext.js";

export const THEME_STORAGE_KEY = "marketpulse-theme";
const VALID_PREFERENCES = new Set(["system", "light", "dark"]);

function getSystemTheme() {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

function getInitialPreference() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored && VALID_PREFERENCES.has(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
  return "system";
}

export function ThemeProvider({ children, defaultTheme }) {
  const [preference, setPreference] = useState(() => {
    if (defaultTheme && VALID_PREFERENCES.has(defaultTheme)) {
      return defaultTheme;
    }
    return getInitialPreference();
  });

  const [systemTheme, setSystemTheme] = useState(() => getSystemTheme());

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  const resolvedTheme = preference === "system" ? systemTheme : preference;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", resolvedTheme);
    document.documentElement.setAttribute("data-theme-preference", preference);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Ignore storage write failures
    }
  }, [resolvedTheme, preference]);

  const setTheme = useCallback((nextPreference) => {
    if (VALID_PREFERENCES.has(nextPreference)) {
      setPreference(nextPreference);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setPreference((prev) => {
      const current = prev === "system" ? getSystemTheme() : prev;
      return current === "dark" ? "light" : "dark";
    });
  }, []);

  const value = useMemo(
    () => ({
      theme: resolvedTheme,
      preference,
      isDark: resolvedTheme === "dark",
      setTheme,
      toggleTheme
    }),
    [resolvedTheme, preference, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
