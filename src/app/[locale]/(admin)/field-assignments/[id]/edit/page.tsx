import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import AssignmentForm from "@/components/field-work/assignment-form";
import { NotFoundError } from "@/server/errors";
import { assignmentForEdit, fieldPageOptions } from "@/server/services/field-assignments";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("fieldWorkEdit") };
}

export default async function EditAssignmentPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("field_assignments.update");
  if (!user) return <Forbidden />;
  const [initial, o] = await Promise.all([
    assignmentForEdit(user, id).catch((e: unknown) => {
      if (e instanceof NotFoundError) notFound();
      throw e;
    }),
    fieldPageOptions(user),
  ]);
  return <AssignmentForm surveys={o.surveys} agents={o.agents} regions={o.regions} districts={o.districts} initial={initial} />;
}
