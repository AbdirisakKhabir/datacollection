"use client";

import type React from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

type ThemeMode = "light" | "dark" | "auto";
type ResolvedTheme = "light" | "dark";

type ThemeContextType = {
  theme: ResolvedTheme; // Resolved theme actually active ("light" or "dark")
  themeMode: ThemeMode; // The configured preference ("light", "dark", or "auto")
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const MODE_KEY = "theme-mode";
const CHANGE_EVENT = "theme-mode-change";

/* The saved preference lives in localStorage; read it as an external store. */
function subscribeMode(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function readMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(MODE_KEY) ?? localStorage.getItem("theme");
    return saved === "dark" || saved === "auto" || saved === "light" ? saved : "light";
  } catch {
    return "light";
  }
}

function subscribeSystem(callback: () => void) {
  const query = window.matchMedia("(prefers-color-scheme: dark)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

const systemPrefersDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const themeMode = useSyncExternalStore(subscribeMode, readMode, () => "light" as ThemeMode);
  const prefersDark = useSyncExternalStore(subscribeSystem, systemPrefersDark, () => false);
  const theme: ResolvedTheme = themeMode === "auto" ? (prefersDark ? "dark" : "light") : themeMode;

  // Sync the resolved theme to the document (an external system).
  useEffect(() => {
    try {
      localStorage.setItem("theme", theme);
    } catch {
      /* storage unavailable */
    }
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.setAttribute("data-color-scheme", theme);
  }, [theme]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode(theme === "light" ? "dark" : "light");
  }, [theme, setThemeMode]);

  const value = useMemo(
    () => ({ theme, themeMode, setThemeMode, toggleTheme }),
    [theme, themeMode, setThemeMode, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};
