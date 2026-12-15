"use client";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { useTranslations } from "next-intl";

export interface LogUser {
  id: string;
  name: string;
}

interface UserFilterProps {
  users: LogUser[];
  value: string;
  onChange: (userId: string) => void;
}

/** Searchable user dropdown. */
export default function UserFilter({ users, value, onChange }: UserFilterProps) {
  const t = useTranslations("activityLog.filters");
  const tc = useTranslations("common");
  const selected = users.find((u) => u.id === value) ?? null;

  return (
    <Combobox
      items={users}
      value={selected}
      onValueChange={(user: LogUser | null) => onChange(user?.id ?? "")}
      itemToStringLabel={(user: LogUser) => user.name}
      isItemEqualToValue={(a: LogUser, b: LogUser) => a.id === b.id}
    >
      <ComboboxInput placeholder={t("allUsers")} aria-label={t("user")} showClear={Boolean(selected)} />
      <ComboboxContent>
        <ComboboxEmpty>{tc("none")}</ComboboxEmpty>
        <ComboboxList>
          {(user: LogUser) => (
            <ComboboxItem key={user.id} value={user}>
              {user.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
