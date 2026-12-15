export interface RegionUsage {
  users: number;
  surveys: number;
  responses: number;
  assignments: number;
  districts: number;
}

export interface RegionRow {
  id: string;
  name: string;
  code: string;
  type: "REGION" | "DISTRICT";
  parentId: string | null;
  isActive: boolean;
  sortOrder: number;
  usage: RegionUsage;
  inUse: boolean;
}

export type RegionNode = RegionRow & { districts: RegionRow[] };

export interface MapStatus {
  total: number;
  matched: string[];
  missing: string[];
  unknownCodes?: string[];
}

export type DialogTarget = { mode: "new"; type: "REGION" | "DISTRICT"; parentId?: string } | { mode: "edit"; region: RegionRow } | null;
