export const themeStorageKey = "englishphile-theme";
export const themeChangeEvent = "englishphile-theme-change";

export function parseThemePreference(value: string | null | undefined) {
  return value === "light" || value === "dark" ? value : "system";
}

export type ThemePreference = ReturnType<typeof parseThemePreference>;

export function applyThemePreference(preference: ThemePreference) {
  if (preference === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = preference;
  window.dispatchEvent(new Event(themeChangeEvent));
}

// Runs in the document head before any themed content can paint.
export const initializeThemeScript = `try {
  const theme = localStorage.getItem(${JSON.stringify(themeStorageKey)});
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {}`;
