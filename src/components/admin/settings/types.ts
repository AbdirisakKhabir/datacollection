import type { SettingInput } from "@/server/settings/registry";

export type { SettingInput };

export interface SettingItem {
  key: string;
  value: unknown;
  hasValue?: boolean;
  source: "stored" | "env" | "default";
  default: unknown;
  secret: boolean;
  input: SettingInput;
  envName: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface GroupData {
  group: string;
  items: SettingItem[];
  canEdit: boolean;
  options: { roles: string[] };
}

export const fieldId = (key: string) => key.replace(/\./g, "_");
