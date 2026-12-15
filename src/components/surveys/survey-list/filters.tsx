"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { SearchIcon } from "@/icons";
import { CHANNELS } from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

export interface SurveyFilters {
  search: string;
  channel: string;
  categoryId: string;
  createdById: string;
  dateFrom: string;
  dateTo: string;
}

interface FiltersProps {
  filters: SurveyFilters;
  owners: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  onChange: (patch: Partial<SurveyFilters>) => void;
  onClear: () => void;
}

export default function Filters({ filters, owners, categories, onChange, onClear }: FiltersProps) {
  const t = useTranslations("surveys");
  const tc = useTranslations("common");
  const [search, setSearch] = useState(filters.search);
  const [prev, setPrev] = useState(filters.search);
  if (prev !== filters.search) {
    setPrev(filters.search);
    setSearch(filters.search);
  }
  useEffect(() => {
    if (search === filters.search) return;
    const id = setTimeout(() => onChange({ search }), 300);
    return () => clearTimeout(id);
  }, [search, filters.search, onChange]);

  const active = Object.values(filters).some(Boolean);

  return (
    <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:px-6 dark:border-gray-800">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <InputGroup>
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
        <OptionSelect
          value={filters.channel}
          onChange={(channel) => onChange({ channel })}
          options={CHANNELS.map((c) => ({ value: c, label: t(`channels.${c}`) }))}
          allLabel={t("filters.allChannels")}
          ariaLabel={t("filters.channel")}
        />
        <OptionSelect
          value={filters.categoryId}
          onChange={(categoryId) => onChange({ categoryId })}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
          allLabel={t("filters.allCategories")}
          ariaLabel={t("filters.category")}
        />
        <OptionSelect
          value={filters.createdById}
          onChange={(createdById) => onChange({ createdById })}
          options={owners.map((o) => ({ value: o.id, label: o.name }))}
          allLabel={t("filters.allOwners")}
          ariaLabel={t("filters.owner")}
        />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
          {t("filters.from")}
          <Input type="date" value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(e) => onChange({ dateFrom: e.target.value })} className="w-44" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
          {t("filters.to")}
          <Input type="date" value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(e) => onChange({ dateTo: e.target.value })} className="w-44" />
        </label>
        {active && (
          <Button variant="ghost" onClick={onClear}>
            {tc("clearFilters")}
          </Button>
        )}
      </div>
    </div>
  );
}
