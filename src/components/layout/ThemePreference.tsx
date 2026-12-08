"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { applyThemePreference, parseThemePreference, themeChangeEvent, themeStorageKey } from "@/lib/theme-preference";

function subscribe(listener: () => void) {
  window.addEventListener(themeChangeEvent, listener);
  return () => window.removeEventListener(themeChangeEvent, listener);
}

function getPreference() {
  return parseThemePreference(document.documentElement.dataset.theme);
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

export function ThemePreferenceSelect() {
  const id = useId();
  const preference = useSyncExternalStore(subscribe, getPreference, () => "system");
  return (
    <div className="grid gap-1 px-2 py-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-ink-soft">Giao diện</label>
      <select id={id} className="field min-h-11 w-full" value={preference} onChange={event => {
        const next = parseThemePreference(event.currentTarget.value);
        applyThemePreference(next);
        try { localStorage.setItem(themeStorageKey, next); } catch { /* Apply for this tab even if storage is unavailable. */ }
      }}>
        <option value="system">Theo hệ thống</option>
        <option value="light">Sáng</option>
        <option value="dark">Tối</option>
      </select>
    </div>
  );
}
