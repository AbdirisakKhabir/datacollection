"use client";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import AnswersCard from "@/components/responses/response-detail/answers-card";
import ReviewCard from "@/components/responses/response-detail/review-card";
import type { ResponseDetail } from "@/components/responses/types";

interface ReviewSheetProps {
  responseId: string | null;
  onClose: () => void;
  onReviewed: () => void;
}

/** Side panel: a flagged response's flags, decision and answers. */
export default function ReviewSheet({ responseId, onClose, onReviewed }: ReviewSheetProps) {
  const t = useTranslations("dataQuality");
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["response", responseId],
    queryFn: () => api<{ data: ResponseDetail }>(`/api/responses/${responseId}`).then((r) => r.data),
    enabled: Boolean(responseId),
  });

  return (
    <Sheet open={Boolean(responseId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{data ? `${data.ref} · ${data.survey.code}` : t("loading")}</SheetTitle>
        </SheetHeader>
        {isLoading || !data ? (
          <div className="flex justify-center py-16">
            <Spinner className="size-6" />
          </div>
        ) : (
          <div className="space-y-6 px-4 pb-6">
            <ReviewCard
              r={data}
              onChanged={(next) => {
                queryClient.setQueryData(["response", responseId], next);
                onReviewed();
              }}
            />
            <section>
              <h3 className="mb-3 text-sm font-medium text-gray-800 dark:text-white/90">{t("answers")}</h3>
              <AnswersCard answers={data.answers} responseId={data.id} compact />
            </section>
            <Link href={`/responses/${data.id}`} className="text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400">
              {t("openFull")}
            </Link>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
