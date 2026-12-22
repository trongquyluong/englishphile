"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { applyThemePreference, parseThemePreference, themeChangeEvent, themeStorageKey } from "@/lib/theme-preference";

const darkScheme = "(prefers-color-scheme: dark)";

function subscribe(listener: () => void) {
  const scheme = window.matchMedia(darkScheme);
  scheme.addEventListener("change", listener);
  window.addEventListener(themeChangeEvent, listener);
  return () => {
    scheme.removeEventListener("change", listener);
    window.removeEventListener(themeChangeEvent, listener);
  };
}

function isDark() {
  const preference = parseThemePreference(document.documentElement.dataset.theme);
  return preference === "dark" || (preference === "system" && window.matchMedia(darkScheme).matches);
}

export function ThemePreferenceSync() {
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.storageArea === window.localStorage && (event.key === themeStorageKey || event.key === null)) {
        applyThemePreference(parseThemePreference(event.newValue));
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return null;
}

export function ThemeSwitch({ className = "theme-switch relative inline-grid size-11 shrink-0 place-items-center rounded-lg border border-line hover:bg-panel-muted" }: { className?: string } = {}) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Giao diện tối"
      title="Đổi giao diện sáng hoặc tối"
      className={className}
      onClick={() => {
        const next = isDark() ? "light" : "dark";
        applyThemePreference(next);
        try { localStorage.setItem(themeStorageKey, next); } catch { /* The current tab still updates. */ }
      }}
    >
      <Sun className="theme-switch-sun size-5" aria-hidden="true" />
      <Moon className="theme-switch-moon size-5" aria-hidden="true" />
    </button>
  );
}
