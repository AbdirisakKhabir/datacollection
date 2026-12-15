import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import type { Paginated, RegionOption, RoleOption, UserRow } from "@/components/admin/users/types";
import UsersList from "@/components/admin/users/users-list";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { PlusIcon } from "@/icons";
import { flattenSearchParams, serialize } from "@/lib/serialize";
import { userListQuerySchema } from "@/lib/validation/user";
import { can } from "@/server/authorize";
import { guardPage } from "@/server/page-guard";
import { userStats } from "@/server/services/dashboard";
import { listRegions } from "@/server/services/regions";
import { roleOptions } from "@/server/services/roles";
import { listUsers } from "@/server/services/users";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("users") };
}

export default async function UsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await guardPage("users.view");
  if (!user) return <Forbidden />;

  const flat = flattenSearchParams(await searchParams);
  const [initial, roles, regions, stats] = await Promise.all([
    listUsers(userListQuerySchema.parse(flat)),
    roleOptions(),
    listRegions(),
    userStats(),
  ]);
  const t = await getTranslations("users");

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        description={t("count", { count: stats.total })}
        actions={
          can(user, "users.create") && (
            <Link href="/admin/users/new" className={buttonVariants()}>
              <PlusIcon className="size-5" />
              {t("add")}
            </Link>
          )
        }
      />
      <UsersList
        initial={serialize<Paginated<UserRow>>(initial)}
        initialQuery={new URLSearchParams(flat).toString()}
        roles={roles as RoleOption[]}
        regions={regions as RegionOption[]}
      />
    </>
  );
}
