"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { SearchIcon } from "@/icons";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { RegionOption, RoleOption } from "../types";

export interface UserFilters {
  search: string;
  roleId: string;
  status: string;
  regionId: string;
}

interface FiltersBarProps {
  filters: UserFilters;
  roles: RoleOption[];
  regions: RegionOption[];
  onChange: (patch: Partial<UserFilters>) => void;
  onClear: () => void;
}

export default function FiltersBar({ filters, roles, regions, onChange, onClear }: FiltersBarProps) {
  const t = useTranslations("users");
  const tc = useTranslations("common");
  const [search, setSearch] = useState(filters.search);

  // Keep the box in sync when the URL changes (back button, Clear filters).
  const [prevSearch, setPrevSearch] = useState(filters.search);
  if (prevSearch !== filters.search) {
    setPrevSearch(filters.search);
    setSearch(filters.search);
  }

  // Debounce typing before updating the URL.
  useEffect(() => {
    if (search === filters.search) return;
    const id = setTimeout(() => onChange({ search }), 300);
    return () => clearTimeout(id);
  }, [search, filters.search, onChange]);

  const hasFilters = Boolean(filters.search || filters.roleId || filters.status || filters.regionId);

  return (
    <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:px-6 lg:flex-row lg:items-center dark:border-gray-800">
      <InputGroup className="lg:max-w-xs">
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:flex lg:flex-1">
        <OptionSelect
          value={filters.roleId}
          onChange={(roleId) => onChange({ roleId })}
          options={roles.map((r) => ({ value: r.id, label: r.name }))}
          allLabel={t("filters.allRoles")}
          ariaLabel={t("filters.role")}
          className="lg:w-44"
        />
        <OptionSelect
          value={filters.status}
          onChange={(status) => onChange({ status })}
          options={(["ACTIVE", "INACTIVE", "LOCKED"] as const).map((s) => ({ value: s, label: t(`status.${s}`) }))}
          allLabel={t("filters.allStatuses")}
          ariaLabel={t("filters.status")}
          className="lg:w-40"
        />
        <OptionSelect
          value={filters.regionId}
          onChange={(regionId) => onChange({ regionId })}
          options={regions.map((r) => ({ value: r.id, label: r.name }))}
          allLabel={t("filters.allRegions")}
          ariaLabel={t("filters.region")}
          className="lg:w-44"
        />
      </div>
      {hasFilters && (
        <Button variant="ghost" onClick={onClear} className="self-start lg:self-auto">
          {tc("clearFilters")}
        </Button>
      )}
    </div>
  );
}
