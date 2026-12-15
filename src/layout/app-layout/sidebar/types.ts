import type { Permission } from "@/server/access";
import React from "react";

export type MenuType = "main" | "surveys" | "dataCollection" | "analytics" | "administration";

export interface SubItem {
  key: string;
  path: string;
  permission?: Permission;
  pro?: boolean;
  new?: boolean;
  target?: string;
}

export interface NavItem {
  key: string;
  icon: React.ReactNode;
  path?: string;
  /** Shown only when the user has this permission. */
  permission?: Permission;
  new?: boolean;
  target?: string;
  subItems?: SubItem[];
}
