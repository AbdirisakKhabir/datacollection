/**
 * Pure checkbox logic for the permission matrix (spec section 4.4).
 * Used by the matrix UI and by the roles service, and unit-tested.
 */
import {
  ACTIONS,
  MODULES,
  type Action,
  type Group,
  type ModuleDefinition,
} from "@/server/access";

export type CheckState = "checked" | "unchecked" | "indeterminate";

const key = (module: string, action: Action) => `${module}.${action}`;

function moduleDef(module: string): ModuleDefinition {
  const def = MODULES.find((m) => m.key === module);
  if (!def) throw new Error(`Unknown module: ${module}`);
  return def;
}

function supports(def: ModuleDefinition, action: Action) {
  return def.actions.includes(action);
}

/**
 * Adds `view` for every module that has any other action.
 * Returns a new, sorted array without duplicates.
 */
export function normalizePermissions(perms: Iterable<string>): string[] {
  const set = new Set(perms);
  for (const name of [...set]) {
    const [module, action] = name.split(".");
    if (action && action !== "view") {
      const def = MODULES.find((m) => m.key === module);
      if (def && supports(def, "view")) set.add(key(module, "view"));
    }
  }
  return [...set].sort();
}

/** Ticks or unticks one cell, applying the View rules. */
export function toggleCell(
  current: ReadonlySet<string>,
  module: string,
  action: Action,
  checked: boolean,
): Set<string> {
  const def = moduleDef(module);
  if (!supports(def, action)) return new Set(current);
  const next = new Set(current);

  if (checked) {
    next.add(key(module, action));
    if (action !== "view" && supports(def, "view")) {
      next.add(key(module, "view"));
    }
  } else if (action === "view") {
    for (const a of def.actions) next.delete(key(module, a));
  } else {
    next.delete(key(module, action));
  }
  return next;
}

/** The row "All" checkbox. */
export function toggleRow(
  current: ReadonlySet<string>,
  module: string,
  checked: boolean,
): Set<string> {
  const def = moduleDef(module);
  const next = new Set(current);
  for (const a of def.actions) {
    if (checked) next.add(key(module, a));
    else next.delete(key(module, a));
  }
  return next;
}

/** A column header checkbox, applied to the given modules (default: all). */
export function toggleColumn(
  current: ReadonlySet<string>,
  action: Action,
  checked: boolean,
  modules: readonly ModuleDefinition[] = MODULES,
): Set<string> {
  let next = new Set(current);
  for (const def of modules) {
    if (supports(def, action)) {
      next = toggleCell(next, def.key, action, checked);
    }
  }
  return next;
}

/** Whether unticking this cell would also clear other ticked actions. */
export function wouldClearRow(
  current: ReadonlySet<string>,
  module: string,
  action: Action,
): Action[] {
  if (action !== "view") return [];
  const def = moduleDef(module);
  return def.actions.filter(
    (a) => a !== "view" && current.has(key(module, a)),
  );
}

function stateOf(checked: number, total: number): CheckState {
  if (total === 0 || checked === 0) return "unchecked";
  return checked === total ? "checked" : "indeterminate";
}

export function rowState(
  current: ReadonlySet<string>,
  module: string,
): CheckState {
  const def = moduleDef(module);
  const checked = def.actions.filter((a) => current.has(key(module, a))).length;
  return stateOf(checked, def.actions.length);
}

export function columnState(
  current: ReadonlySet<string>,
  action: Action,
  modules: readonly ModuleDefinition[] = MODULES,
): CheckState {
  const applicable = modules.filter((m) => supports(m, action));
  const checked = applicable.filter((m) =>
    current.has(key(m.key, action)),
  ).length;
  return stateOf(checked, applicable.length);
}

export function groupCount(
  current: ReadonlySet<string>,
  group: Group,
): { checked: number; total: number } {
  const mods = MODULES.filter((m) => m.group === group);
  let checked = 0;
  let total = 0;
  for (const m of mods) {
    for (const a of m.actions) {
      total++;
      if (current.has(key(m.key, a))) checked++;
    }
  }
  return { checked, total };
}

/** Columns that at least one module supports, in canonical order. */
export function matrixColumns(
  modules: readonly ModuleDefinition[] = MODULES,
): Action[] {
  return ACTIONS.filter((a) => modules.some((m) => supports(m, a)));
}

export function diffPermissions(
  before: Iterable<string>,
  after: Iterable<string>,
): { added: string[]; removed: string[] } {
  const b = new Set(before);
  const a = new Set(after);
  return {
    added: [...a].filter((p) => !b.has(p)).sort(),
    removed: [...b].filter((p) => !a.has(p)).sort(),
  };
}

export function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>) {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}
