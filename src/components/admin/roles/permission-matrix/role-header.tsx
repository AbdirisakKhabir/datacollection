"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { LockIcon, PencilIcon, UsersIcon } from "@/icons";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { RoleDetails } from "../types";

interface RoleHeaderProps {
  role: RoleDetails;
  editable: boolean;
  onSave: (values: { name: string; description: string }) => Promise<string | null>;
}

/** Role name and description, editable inline, with the user count link. */
export default function RoleHeader({ role, editable, onSave }: RoleHeaderProps) {
  const t = useTranslations("roles");
  const tc = useTranslations("common");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const problem = await onSave({ name, description });
    setSaving(false);
    if (problem) setError(problem);
    else {
      setError(null);
      setEditing(false);
    }
  };

  return (
    <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 lg:p-6 dark:border-gray-800 dark:bg-white/3">
      {editing ? (
        <div className="space-y-3">
          <Field data-invalid={Boolean(error)}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label={t("dialog.name")}
              aria-invalid={error ? true : undefined}
              className="text-lg font-semibold"
              autoFocus
            />
            <FieldError>{error}</FieldError>
          </Field>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-label={t("dialog.description")}
            rows={2}
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={save} disabled={saving}>
              {tc("save")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditing(false);
                setName(role.name);
                setDescription(role.description ?? "");
                setError(null);
              }}
            >
              {tc("cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {role.isLocked && <LockIcon className="size-5 text-amber-500" aria-label={t("locked")} />}
              <h1 className="text-lg font-semibold text-gray-800 dark:text-white/90">{role.name}</h1>
              {role.isSystem && (
                <Badge size="sm" color="gray">
                  {t("system")}
                </Badge>
              )}
              {editable && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setEditing(true)}
                  aria-label={t("matrix.editDetails")}
                >
                  <PencilIcon className="size-4" />
                </Button>
              )}
            </div>
            {role.description && (
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{role.description}</p>
            )}
          </div>
          <Link
            href={`/admin/users?roleId=${role.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400"
          >
            <UsersIcon className="size-4" />
            {t("matrix.usersLink", { count: role.usersCount })}
          </Link>
        </div>
      )}
    </div>
  );
}
