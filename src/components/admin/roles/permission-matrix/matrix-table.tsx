"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ChevronDownIcon } from "@/icons";
import {
  columnState,
  groupCount,
  matrixColumns,
  rowState,
  type CheckState,
} from "@/lib/permission-matrix";
import { GROUPS, MODULES, type Action, type Group } from "@/server/access";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";

interface MatrixTableProps {
  value: ReadonlySet<string>;
  readOnly: boolean;
  collapsed: ReadonlySet<Group>;
  onToggleGroup: (group: Group) => void;
  onCell: (module: string, action: Action, checked: boolean) => void;
  onRow: (module: string, checked: boolean) => void;
  onColumn: (action: Action, checked: boolean) => void;
}

const COLUMNS = matrixColumns();

function MatrixCheckbox({
  state,
  label,
  disabled,
  onChange,
}: {
  state: CheckState | boolean;
  label: string;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const checked = state === true || state === "checked";
  const indeterminate = state === "indeterminate";
  return (
    <Checkbox
      size="lg"
      checked={checked}
      indeterminate={indeterminate}
      disabled={disabled}
      aria-label={label}
      // An indeterminate box becomes fully ticked on click.
      onCheckedChange={(next) => onChange(indeterminate ? true : Boolean(next))}
    />
  );
}

export default function MatrixTable({
  value,
  readOnly,
  collapsed,
  onToggleGroup,
  onCell,
  onRow,
  onColumn,
}: MatrixTableProps) {
  const t = useTranslations("access");
  const tm = useTranslations("roles.matrix");

  const cellClass = "w-20 px-2 py-1.5 text-center";

  return (
    <div className="max-h-[calc(100vh-14rem)] overflow-auto rounded-2xl border border-gray-200 bg-white custom-scrollbar dark:border-gray-800 dark:bg-white/3">
      <table className="w-full min-w-200 border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky top-0 z-20 border-b border-gray-200 bg-gray-50 px-5 py-3 text-start text-xs font-medium text-gray-500 uppercase dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
              {tm("module")}
            </th>
            {COLUMNS.map((action) => (
              <th
                key={action}
                scope="col"
                className="sticky top-0 z-20 border-b border-gray-200 bg-gray-50 px-2 py-3 text-center text-xs font-medium text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400"
              >
                <div className="flex flex-col items-center gap-2">
                  <span>{t(`actions.${action}`)}</span>
                  <MatrixCheckbox
                    state={columnState(value, action)}
                    label={`${tm("all")} ${t(`actions.${action}`)}`}
                    disabled={readOnly}
                    onChange={(checked) => onColumn(action, checked)}
                  />
                </div>
              </th>
            ))}
            <th
              scope="col"
              className="sticky top-0 z-20 border-b border-s border-gray-200 bg-gray-50 px-2 py-3 text-center text-xs font-medium text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400"
            >
              {tm("all")}
            </th>
          </tr>
        </thead>
        {GROUPS.map((group) => {
          const modules = MODULES.filter((m) => m.group === group);
          const { checked, total } = groupCount(value, group);
          const isCollapsed = collapsed.has(group);
          const groupLabel = t(`groups.${group}`);
          return (
            <tbody key={group}>
              <tr>
                <th
                  colSpan={COLUMNS.length + 2}
                  scope="rowgroup"
                  className="border-b border-gray-100 bg-gray-50/60 p-0 text-start dark:border-gray-800 dark:bg-white/2"
                >
                  <button
                    type="button"
                    onClick={() => onToggleGroup(group)}
                    aria-expanded={!isCollapsed}
                    aria-label={isCollapsed ? tm("expand", { group: groupLabel }) : tm("collapse", { group: groupLabel })}
                    className="flex w-full items-center gap-2 px-5 py-2.5 text-sm font-semibold text-gray-800 dark:text-white/90"
                  >
                    <ChevronDownIcon
                      className={cn("size-4 text-gray-500 transition-transform", isCollapsed && "-rotate-90 rtl:rotate-90")}
                    />
                    {groupLabel}
                    <span className="ms-auto text-xs font-normal text-gray-500 dark:text-gray-400">
                      {tm("groupCount", { checked, total })}
                    </span>
                  </button>
                </th>
              </tr>
              {!isCollapsed &&
                modules.map((m) => {
                  const label = t(`modules.${m.key}.label`);
                  return (
                    <tr key={m.key} className="hover:bg-gray-50 dark:hover:bg-white/2">
                      <th scope="row" className="border-b border-gray-100 px-5 py-1.5 text-start font-normal dark:border-gray-800">
                        <Tooltip>
                          <TooltipTrigger className="cursor-help ps-6 text-gray-700 decoration-dotted underline-offset-4 hover:underline dark:text-gray-300">
                            {label}
                          </TooltipTrigger>
                          <TooltipContent>{t(`modules.${m.key}.description`)}</TooltipContent>
                        </Tooltip>
                      </th>
                      {COLUMNS.map((action) => (
                        <td key={action} className={cn(cellClass, "border-b border-gray-100 dark:border-gray-800")}>
                          <div className="flex size-10 items-center justify-center mx-auto">
                            {m.actions.includes(action) ? (
                              <MatrixCheckbox
                                state={value.has(`${m.key}.${action}`)}
                                label={`${label}: ${t(`actions.${action}`)}`}
                                disabled={readOnly}
                                onChange={(next) => onCell(m.key, action, next)}
                              />
                            ) : (
                              <span className="text-gray-300 dark:text-gray-600" aria-label={tm("notApplicable")}>
                                –
                              </span>
                            )}
                          </div>
                        </td>
                      ))}
                      <td className={cn(cellClass, "border-b border-s border-gray-100 dark:border-gray-800")}>
                        <div className="flex size-10 items-center justify-center mx-auto">
                          <MatrixCheckbox
                            state={rowState(value, m.key)}
                            label={`${label}: ${tm("all")}`}
                            disabled={readOnly}
                            onChange={(next) => onRow(m.key, next)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
