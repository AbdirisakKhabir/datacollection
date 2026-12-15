import { useLiveQuery } from "dexie-react-hooks";
import { fieldDb, getMeta } from "./db";

/**
 * Field app rules from Settings › Field app (and the phone pattern from
 * Settings › Public survey page), sent with every download and kept on the
 * phone so they work offline.
 */
export interface AppSettings {
  pinMin: number;
  pinMax: number;
  lockMinutes: number;
  keepSentDays: number;
  phonePattern: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = { pinMin: 4, pinMax: 6, lockMinutes: 5, keepSentDays: 7, phonePattern: "^\\+2526[3]\\d{7}$" };

export async function appSettings(): Promise<AppSettings> {
  return { ...DEFAULT_APP_SETTINGS, ...((await getMeta<Partial<AppSettings>>("appSettings")) ?? {}) };
}

export function useAppSettings(): AppSettings {
  const stored = useLiveQuery(() => fieldDb().meta.get("appSettings"), []);
  return { ...DEFAULT_APP_SETTINGS, ...((stored?.value as Partial<AppSettings> | undefined) ?? {}) };
}

export function phoneRegex(s: AppSettings) {
  try {
    return new RegExp(s.phonePattern);
  } catch {
    return new RegExp(DEFAULT_APP_SETTINGS.phonePattern);
  }
}
