"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { SearchIcon } from "@/icons";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { LOG_ACTIONS, LOG_MODULES, type RangeKey } from "./constants";
import UserFilter, { type LogUser } from "./user-filter";

export interface LogFilters {
  userId: string;
  module: string;
  action: string;
  range: RangeKey;
  from: string;
  to: string;
  search: string;
}

interface FiltersProps {
  filters: LogFilters;
  users: LogUser[];
  onChange: (patch: Partial<LogFilters>) => void;
  onClear: () => void;
}

export default function Filters({ filters, users, onChange, onClear }: FiltersProps) {
  const t = useTranslations("activityLog");
  const tc = useTranslations("common");
  const [search, setSearch] = useState(filters.search);
  const [prevSearch, setPrevSearch] = useState(filters.search);
  if (prevSearch !== filters.search) {
    setPrevSearch(filters.search);
    setSearch(filters.search);
  }

  useEffect(() => {
    if (search === filters.search) return;
    const id = setTimeout(() => onChange({ search }), 300);
    return () => clearTimeout(id);
  }, [search, filters.search, onChange]);

  const active = Object.values(filters).some(Boolean);

  return (
    <div className="space-y-3 border-b border-gray-100 p-4 sm:px-6 dark:border-gray-800">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <InputGroup className="xl:col-span-1">
          <InputGroupAddon align="inline-start">
            <SearchIcon className="size-5 text-gray-500 dark:text-gray-400" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("filters.search")}
            aria-label={t("filters.search")}
          />
        </InputGroup>
        <UserFilter users={users} value={filters.userId} onChange={(userId) => onChange({ userId })} />
        <OptionSelect
          value={filters.module}
          onChange={(module) => onChange({ module })}
          options={LOG_MODULES.map((m) => ({ value: m, label: t(`modules.${m}`) }))}
          allLabel={t("filters.allModules")}
          ariaLabel={t("filters.module")}
        />
        <OptionSelect
          value={filters.action}
          onChange={(action) => onChange({ action })}
          options={LOG_ACTIONS.map((a) => ({ value: a, label: t(`actions.${a}`) }))}
          allLabel={t("filters.allActions")}
          ariaLabel={t("filters.action")}
        />
        <OptionSelect
          value={filters.range}
          onChange={(range) => onChange({ range: range as RangeKey, from: "", to: "" })}
          options={[
            { value: "today", label: t("filters.today") },
            { value: "7d", label: t("filters.last7") },
            { value: "30d", label: t("filters.last30") },
            { value: "custom", label: t("filters.custom") },
          ]}
          allLabel={t("filters.anyTime")}
          ariaLabel={t("filters.range")}
        />
      </div>
      {(filters.range === "custom" || active) && (
        <div className="flex flex-wrap items-end gap-3">
          {filters.range === "custom" && (
            <>
              <label className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
                {t("filters.from")}
                <Input
                  type="date"
                  value={filters.from}
                  max={filters.to || undefined}
                  onChange={(e) => onChange({ from: e.target.value })}
                  className="w-44"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
                {t("filters.to")}
                <Input
                  type="date"
                  value={filters.to}
                  min={filters.from || undefined}
                  onChange={(e) => onChange({ to: e.target.value })}
                  className="w-44"
                />
              </label>
            </>
          )}
          {active && (
            <Button variant="ghost" onClick={onClear}>
              {tc("clearFilters")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
