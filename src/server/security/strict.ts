import { z, type ZodType } from "zod";

/**
 * Phase 7 §6.1: request bodies reject unknown fields. strictDeep() returns
 * a copy of a schema where every object (at any depth, inside optional,
 * nullable, default, arrays, unions, records and pipes) refuses keys it
 * doesn't define, keeping the refinements. Objects that explicitly allow
 * extra keys (.passthrough() / .catchall()) are left alone.
 */

type Def = Record<string, unknown> & { type: string };
const cache = new WeakMap<ZodType, ZodType>();

const defOf = (s: ZodType) => (s as unknown as { _zod: { def: Def } })._zod.def;
const clone = (s: ZodType, def: Def) => (s as unknown as { clone: (d: Def) => ZodType }).clone(def);

export function strictDeep<T extends ZodType>(schema: T): T {
  const hit = cache.get(schema);
  if (hit) return hit as T;
  const out = convert(schema);
  cache.set(schema, out);
  return out as T;
}

function convert(s: ZodType): ZodType {
  const def = defOf(s);
  switch (def.type) {
    case "object": {
      const shape = def.shape as Record<string, ZodType>;
      const next = Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, strictDeep(v)]));
      // .passthrough() / .catchall(x) were chosen on purpose.
      return clone(s, { ...def, shape: next, catchall: def.catchall ?? z.never() });
    }
    case "optional":
    case "nullable":
    case "default":
    case "prefault":
    case "catch":
    case "readonly":
    case "nonoptional":
      return clone(s, { ...def, innerType: strictDeep(def.innerType as ZodType) });
    case "array":
      return clone(s, { ...def, element: strictDeep(def.element as ZodType) });
    case "union":
      return clone(s, { ...def, options: (def.options as ZodType[]).map(strictDeep) });
    case "intersection":
      // Each side would reject the other's keys: leave intersections as they are.
      return s;
    case "record":
      return clone(s, { ...def, valueType: strictDeep(def.valueType as ZodType) });
    case "tuple":
      return clone(s, { ...def, items: (def.items as ZodType[]).map(strictDeep) });
    case "pipe":
      return clone(s, { ...def, in: strictDeep(def.in as ZodType) });
    default:
      return s;
  }
}
