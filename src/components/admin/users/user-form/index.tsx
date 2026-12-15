"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import { api, applyFieldErrors } from "@/lib/api-client";
import { useCurrentUser } from "@/lib/can";
import { createUserSchema, updateUserSchema } from "@/lib/validation/user";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import TempPasswordDialog from "../temp-password-dialog";
import type { RegionOption, RoleOption, UserDetailsData, UserRow } from "../types";
import AccessCard from "./access-card";
import PersonalCard from "./personal-card";
import type { UserFormValues } from "./types";

interface UserFormProps {
  mode: "create" | "edit";
  user?: UserDetailsData;
  roles: RoleOption[];
  regions: RegionOption[];
  rolePermissions: Record<string, string[]>;
  /** Settings › General › default dashboard language for new users. */
  defaultLanguage?: "EN" | "SO";
}

export default function UserForm({ mode, user, roles, regions, rolePermissions, defaultLanguage = "EN" }: UserFormProps) {
  const t = useTranslations("users");
  const tc = useTranslations("common");
  const toast = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useCurrentUser();
  const [created, setCreated] = useState<{ id: string; name: string; password: string } | null>(null);

  // Only a Super Admin may give someone the Super Admin role.
  const roleChoices = roles.filter((r) => !r.isLocked || me.role.isLocked || r.id === user?.role.id);

  const form = useForm<UserFormValues>({
    resolver: zodResolver(mode === "create" ? createUserSchema : updateUserSchema) as unknown as Resolver<UserFormValues>,
    defaultValues: {
      name: user?.name ?? "",
      email: user?.email ?? "",
      phone: user?.phone ?? "",
      language: user?.language ?? defaultLanguage,
      roleId: user?.role.id ?? "",
      status: user?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
      regionScope: user?.regionScope ?? "ALL",
      regionIds: user?.regions.map((r) => r.id) ?? [],
      generatePassword: true,
      password: "",
    },
  });

  const onSubmit = async (values: UserFormValues) => {
    const body = {
      ...values,
      regionIds: values.regionScope === "SELECTED" ? values.regionIds : [],
      ...(mode === "edit" ? { generatePassword: undefined, password: undefined } : {}),
    };
    try {
      if (mode === "create") {
        const res = await api<{ data: UserRow; temporaryPassword?: string }>("/api/users", {
          method: "POST",
          body,
        });
        await queryClient.invalidateQueries({ queryKey: ["users"] });
        toast.success(t("toasts.created", { name: res.data.name }));
        if (res.temporaryPassword) {
          setCreated({ id: res.data.id, name: res.data.name, password: res.temporaryPassword });
        } else {
          router.push(`/admin/users/${res.data.id}`);
        }
      } else {
        const res = await api<{ data: UserRow }>(`/api/users/${user!.id}`, { method: "PATCH", body });
        await queryClient.invalidateQueries({ queryKey: ["users"] });
        toast.success(t("toasts.updated", { name: res.data.name }));
        router.push(`/admin/users/${user!.id}`);
        router.refresh();
      }
    } catch (e) {
      if (!applyFieldErrors(e, form.setError)) {
        toast.error(e instanceof Error ? e.message : tc("genericError"));
      }
    }
  };

  const submitting = form.formState.isSubmitting;
  const cancelHref = mode === "edit" ? `/admin/users/${user!.id}` : "/admin/users";

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PersonalCard form={form} />
        <AccessCard
          form={form}
          mode={mode}
          roles={roleChoices}
          regions={regions}
          rolePermissions={rolePermissions}
          isSelf={mode === "edit" && user?.id === me.id}
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <Link
          href={cancelHref}
          className={buttonVariants({ variant: "outline" })}
        >
          {t("form.cancel")}
        </Link>
        <Button type="submit" disabled={submitting}>
          {mode === "create"
            ? submitting
              ? t("form.creating")
              : t("form.create")
            : submitting
              ? t("form.saving")
              : t("form.save")}
        </Button>
      </div>

      <TempPasswordDialog
        password={created?.password ?? null}
        userName={created?.name ?? ""}
        onClose={() => {
          const id = created?.id;
          setCreated(null);
          if (id) router.push(`/admin/users/${id}`);
        }}
      />
    </form>
  );
}
