import { useCallback, useEffect, useState } from "react";

export const DEMO_THEME_STORAGE_KEY = "aurelia-theme";

function readExplicitTheme() {
  try {
    const val = window.localStorage.getItem(DEMO_THEME_STORAGE_KEY);
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function getSystemTheme() {
  try {
    if (typeof window.matchMedia === "function") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
  } catch {
    // Ignore matchMedia errors
  }
  return "light";
}

function applyThemeToDom(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.style.colorScheme = theme;
}

/**
 * Manages Light/Dark theme for the demo website without touching tracking SDK or consent.
 * Priority: explicit localStorage preference -> OS prefers-color-scheme.
 */
export function useDemoTheme() {
  const [explicitTheme, setExplicitTheme] = useState(() => readExplicitTheme());
  const [systemTheme, setSystemTheme] = useState(() => getSystemTheme());

  const resolvedTheme = explicitTheme ?? systemTheme;

  useEffect(() => {
    applyThemeToDom(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (explicitTheme !== null) return undefined;
    if (typeof window.matchMedia !== "function") return undefined;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleChange);
      return () => mediaQuery.removeEventListener("change", handleChange);
    }
    if (typeof mediaQuery.addListener === "function") {
      mediaQuery.addListener(handleChange);
      return () => mediaQuery.removeListener(handleChange);
    }
    return undefined;
  }, [explicitTheme]);

  const toggleTheme = useCallback(() => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setExplicitTheme(next);
    try {
      window.localStorage.setItem(DEMO_THEME_STORAGE_KEY, next);
    } catch {
      // Session-only fallback when localStorage is unavailable
    }
  }, [resolvedTheme]);

  const clearThemePreference = useCallback(() => {
    setExplicitTheme(null);
    setSystemTheme(getSystemTheme());
    try {
      window.localStorage.removeItem(DEMO_THEME_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    theme: resolvedTheme,
    isExplicit: explicitTheme !== null,
    toggleTheme,
    clearThemePreference
  };
}
