/**
 * Single source of truth for every module and the actions it supports.
 * The seed script, the API and the permission matrix UI all read from here,
 * so adding a module later is a one-line change.
 *
 * This file has no server-only imports so client components can use it too.
 */

export const ACTIONS = [
  "view",
  "create",
  "update",
  "delete",
  "export",
  "publish",
  "approve",
] as const;
export type Action = (typeof ACTIONS)[number];

export const ACCESS = {
  Overview: {
    dashboard: { label: "Dashboard", actions: ["view"] },
  },
  "Survey Management": {
    surveys: {
      label: "Surveys",
      actions: ["view", "create", "update", "delete", "publish"],
    },
    distributions: {
      label: "Send Surveys",
      actions: ["view", "create", "update", "delete"],
    },
  },
  "Data Collection": {
    responses: {
      label: "Responses",
      actions: ["view", "create", "update", "delete", "export"],
    },
    data_quality: { label: "Data Quality", actions: ["view", "approve"] },
    field_assignments: {
      label: "Field Assignments",
      actions: ["view", "create", "update", "delete"],
    },
  },
  Analytics: {
    reports: { label: "Reports & Analytics", actions: ["view", "export"] },
  },
  Administration: {
    users: { label: "Users", actions: ["view", "create", "update", "delete"] },
    roles: {
      label: "Roles & Permissions",
      actions: ["view", "create", "update", "delete"],
    },
    activity_log: { label: "Activity Log", actions: ["view", "export"] },
    regions: {
      label: "Regions",
      actions: ["view", "create", "update", "delete"],
    },
    settings: { label: "Settings", actions: ["view", "update"] },
    security: { label: "Security", actions: ["view", "update"] },
  },
} as const satisfies Record<
  string,
  Record<string, { label: string; actions: readonly Action[] }>
>;

type AccessMap = typeof ACCESS;
export type Group = keyof AccessMap;
export type Module = {
  [G in Group]: keyof AccessMap[G];
}[Group] &
  string;

type ActionsOf<T> = T extends { actions: readonly (infer A)[] } ? A : never;

type PermissionsIn<G extends Group> = {
  [M in keyof AccessMap[G]]: `${M & string}.${ActionsOf<AccessMap[G][M]> & string}`;
}[keyof AccessMap[G]];

/** Every valid "module.action" string, e.g. "surveys.create". */
export type Permission = { [G in Group]: PermissionsIn<G> }[Group];

export interface ModuleDefinition {
  key: Module;
  group: Group;
  label: string;
  actions: readonly Action[];
}

export const MODULES: ModuleDefinition[] = Object.entries(ACCESS).flatMap(
  ([group, modules]) =>
    Object.entries(modules).map(([key, def]) => ({
      key: key as Module,
      group: group as Group,
      label: def.label,
      actions: def.actions as readonly Action[],
    })),
);

export const GROUPS = Object.keys(ACCESS) as Group[];

export const ALL_PERMISSIONS: Permission[] = MODULES.flatMap((m) =>
  m.actions.map((a) => `${m.key}.${a}` as Permission),
);

const PERMISSION_SET = new Set<string>(ALL_PERMISSIONS);

export function isValidPermission(name: string): name is Permission {
  return PERMISSION_SET.has(name);
}

export function parsePermission(name: Permission): {
  module: Module;
  action: Action;
} {
  const [module, action] = name.split(".") as [Module, Action];
  return { module, action };
}

export function getModule(key: string): ModuleDefinition | undefined {
  return MODULES.find((m) => m.key === key);
}
