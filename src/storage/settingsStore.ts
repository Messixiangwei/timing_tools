import { defaultSettings, normalizeSettings, type AppSettings } from "../core/timerSettings";

const STORAGE_KEY = "timing-tools-settings-v1";

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return normalizeSettings(raw ? JSON.parse(raw) : defaultSettings);
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: AppSettings) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeSettings(settings)));
}
