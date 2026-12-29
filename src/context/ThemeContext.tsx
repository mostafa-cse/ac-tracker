import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { STORAGE_KEYS } from "../utils/storage";

export type ColorSchemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  preference: ColorSchemePreference;
  resolved: ResolvedTheme;
  toggleTheme: () => void;
  setPreference: (pref: ColorSchemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredPreference(): ColorSchemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.COLOR_SCHEME);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Ignore storage access errors.
  }
  return "system";
}

function getSystemIsDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyMetaColorScheme(pref: ColorSchemePreference): void {
  if (typeof document === "undefined") return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const content = pref === "system" ? "light dark" : pref;
  if (meta) {
    meta.content = content;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ColorSchemePreference>(readStoredPreference);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemIsDark);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    applyMetaColorScheme(preference);
  }, [preference]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEYS.COLOR_SCHEME) return;
      setPreferenceState(
        event.newValue === "light" || event.newValue === "dark" ? event.newValue : "system",
      );
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const resolved: ResolvedTheme =
    preference === "system" ? (systemDark ? "dark" : "light") : preference;

  const setPreference = useCallback((next: ColorSchemePreference) => {
    setPreferenceState(next);
    try {
      if (next === "system") {
        localStorage.removeItem(STORAGE_KEYS.COLOR_SCHEME);
      } else {
        localStorage.setItem(STORAGE_KEYS.COLOR_SCHEME, next);
      }
    } catch {
      // Ignore storage failures.
    }
  }, []);

  /**
   * Two-state comfort toggle following Modern Web Guidance:
   * toggle to the opposite of what is currently rendered; revert to "system" when returning to OS preference.
   */
  const toggleTheme = useCallback(() => {
    const target: ResolvedTheme = resolved === "dark" ? "light" : "dark";
    const systemResolved: ResolvedTheme = systemDark ? "dark" : "light";
    setPreference(target === systemResolved ? "system" : target);
  }, [resolved, systemDark, setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, resolved, toggleTheme, setPreference }),
    [preference, resolved, toggleTheme, setPreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
