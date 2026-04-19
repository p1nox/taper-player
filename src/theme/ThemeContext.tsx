import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ThemeKey = "dark" | "light" | "vintage-1" | "vintage-2";

export type ThemeOption = {
  key: ThemeKey;
  label: string;
  hint: string;
};

export const THEMES: readonly ThemeOption[] = [
  { key: "dark", label: "Dark", hint: "Spotify-style" },
  { key: "light", label: "Light", hint: "Daytime" },
  { key: "vintage-1", label: "Vintage I", hint: "Classic skin" },
  { key: "vintage-2", label: "Vintage II", hint: "Media Player era" },
];

const STORAGE_KEY = "taper-player:theme";
const DEFAULT_THEME: ThemeKey = "dark";

function readStoredTheme(): ThemeKey {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && THEMES.some((t) => t.key === raw)) return raw as ThemeKey;
  } catch {
    // localStorage may be unavailable — fall through to default.
  }
  return DEFAULT_THEME;
}

type ThemeContextValue = {
  theme: ThemeKey;
  setTheme: (theme: ThemeKey) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeKey>(() => readStoredTheme());

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore — persistence is best-effort.
    }
  }, [theme]);

  const setTheme = useCallback((next: ThemeKey) => {
    setThemeState(next);
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
