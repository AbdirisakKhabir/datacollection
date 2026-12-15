"use client";

import { createContext, useContext } from "react";
import type { T } from "@/field/i18n";

export type Route =
  | { name: "home" }
  | { name: "assignment"; id: string }
  | { name: "interview"; id: string }
  | { name: "sync" }
  | { name: "settings" };

export interface FieldAppContext {
  t: T;
  language: string;
  setLanguage: (l: string) => void;
  online: boolean;
  go: (route: Route) => void;
  sync: () => void;
  syncing: boolean;
  /** An interview screen is open (blocks updates, longer PIN timeout). */
  setInterviewOpen: (open: boolean) => void;
}

export const Ctx = createContext<FieldAppContext | null>(null);

export function useField() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useField outside FieldApp");
  return c;
}

export function routeToPath(r: Route) {
  switch (r.name) {
    case "home":
      return "/collect";
    case "assignment":
      return `/collect/assignments/${r.id}`;
    case "interview":
      return `/collect/interview/${r.id}`;
    case "sync":
      return "/collect/sync";
    case "settings":
      return "/collect/settings";
  }
}

export function pathToRoute(path: string): Route {
  const parts = path.replace(/^\/collect\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "assignments" && parts[1]) return { name: "assignment", id: parts[1] };
  if (parts[0] === "interview" && parts[1]) return { name: "interview", id: parts[1] };
  if (parts[0] === "sync") return { name: "sync" };
  if (parts[0] === "settings") return { name: "settings" };
  return { name: "home" };
}
