import { isValidNotificationKey } from "@/lib/notifications/core";

export const GUEST_NOTIFICATION_READS_STORAGE_KEY = "englishphile-notifications-read-v1";
const CHANGE_EVENT = "englishphile-notifications-read-change";
const MAX_STORED_KEYS = 200;

let memoryReadKeys: string | undefined;

export function parseGuestReadKeys(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!isValidNotificationKey(item) || seen.has(item)) continue;
      seen.add(item);
      unique.push(item);
      if (unique.length >= MAX_STORED_KEYS) break;
    }
    return unique;
  } catch {
    return [];
  }
}

export function getGuestReadSnapshot(): string {
  if (memoryReadKeys !== undefined) return memoryReadKeys;
  try {
    return window.localStorage.getItem(GUEST_NOTIFICATION_READS_STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function getServerGuestReadSnapshot(): string {
  return "[]";
}

export function subscribeGuestNotificationReads(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === GUEST_NOTIFICATION_READS_STORAGE_KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function saveGuestNotificationReads(keysToAdd: readonly string[]) {
  const existing = parseGuestReadKeys(getGuestReadSnapshot());
  const merged = new Set(existing);
  for (const key of keysToAdd) {
    if (isValidNotificationKey(key)) merged.add(key);
  }
  const serialized = JSON.stringify([...merged].slice(-MAX_STORED_KEYS));
  try {
    window.localStorage.setItem(GUEST_NOTIFICATION_READS_STORAGE_KEY, serialized);
    memoryReadKeys = undefined;
  } catch {
    memoryReadKeys = serialized;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
