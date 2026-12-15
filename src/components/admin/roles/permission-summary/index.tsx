"use client";

import { Badge } from "@/components/ui/badge";
import { GROUPS, MODULES, type Group } from "@/server/access";
import { useTranslations } from "next-intl";

interface PermissionSummaryProps {
  permissions: string[];
  isLocked?: boolean;
  emptyText?: string;
}

/** Read-only list of what a role allows, grouped like the matrix. */
export default function PermissionSummary({ permissions, isLocked, emptyText }: PermissionSummaryProps) {
  const t = useTranslations("access");
  const granted = new Set(permissions);

  const groups = GROUPS.map((group: Group) => ({
    group,
    modules: MODULES.filter((m) => m.group === group)
      .map((m) => ({
        ...m,
        allowed: m.actions.filter((a) => isLocked || granted.has(`${m.key}.${a}`)),
      }))
      .filter((m) => m.allowed.length > 0),
  })).filter((g) => g.modules.length > 0);

  if (groups.length === 0) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">{emptyText}</p>;
  }

  return (
    <div className="space-y-5">
      {groups.map(({ group, modules }) => (
        <section key={group}>
          <h4 className="mb-2 text-xs font-medium tracking-wide text-gray-400 uppercase">
            {t(`groups.${group}`)}
          </h4>
          <ul className="space-y-2">
            {modules.map((m) => (
              <li
                key={m.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 px-3 py-2 dark:border-gray-800"
              >
                <span className="text-sm font-medium text-gray-800 dark:text-white/90">
                  {t(`modules.${m.key}.label`)}
                </span>
                <span className="flex flex-wrap gap-1">
                  {m.allowed.map((a) => (
                    <Badge key={a} size="sm" color="gray">
                      {t(`actions.${a}`)}
                    </Badge>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
