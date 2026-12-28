"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { EditorFontSize, ThemeMode } from "@/types";

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  editorFontSize: EditorFontSize;
  setEditorFontSize: (size: EditorFontSize) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const THEME_STORAGE_KEY = "codenexa-theme";
const FONT_SIZE_STORAGE_KEY = "codenexa-editor-font-size";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Deep charcoal (#080A09) + electric lime (#C6F52A) is CodeNexa's primary theme
  const [theme, setThemeState] = useState<ThemeMode>("dark");
  const [editorFontSize, setEditorFontSizeState] = useState<EditorFontSize>(14);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (storedTheme === "dark" || storedTheme === "light") {
        setThemeState(storedTheme);
      }
      const storedSize = Number(localStorage.getItem(FONT_SIZE_STORAGE_KEY));
      if (storedSize === 12 || storedSize === 14 || storedSize === 16) {
        setEditorFontSizeState(storedSize);
      }
    } catch {
      // Ignore storage access errors
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme, mounted]);

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
  };

  const toggleTheme = () => {
    setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const setEditorFontSize = (size: EditorFontSize) => {
    setEditorFontSizeState(size);
    try {
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(size));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        editorFontSize,
        setEditorFontSize,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
