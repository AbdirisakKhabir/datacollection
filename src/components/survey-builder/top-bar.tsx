"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon, CheckIcon, EyeIcon, RedoIcon, UndoIcon, WorkflowIcon } from "@/icons";
import { cn } from "@/utils";
import { useFormatter, useTranslations } from "next-intl";
import SurveyStatusBadge from "../surveys/common/status-badge";
import type { SurveySummary } from "../surveys/common/types";
import { useBuilder } from "./store";
import StylePopover from "./style-popover";
import type { ValidationState } from "./use-validation";

interface TopBarProps {
  survey: SurveySummary;
  title: string;
  validation: ValidationState;
  canPublish: boolean;
  canEditSurvey: boolean;
  isDraft: boolean;
  onPreview: () => void;
  onValidate: () => void;
  onPublish: () => void;
  onEditSurvey: () => void;
  onRetrySave: () => void;
}

export default function TopBar({ survey, title, validation, canPublish, canEditSurvey, isDraft, onPreview, onValidate, onPublish, onEditSurvey, onRetrySave }: TopBarProps) {
  const t = useTranslations("surveys");
  const format = useFormatter();
  const s = useBuilder();

  const saveLabel = {
    idle: null,
    pending: t("builder.unsaved"),
    saving: t("builder.saving"),
    saved: s.savedAt ? t("builder.saved", { time: format.dateTime(s.savedAt, { timeStyle: "short" }) }) : null,
    error: t("builder.saveFailed"),
    conflict: t("builder.saveFailed"),
  }[s.saveState];

  const count = validation.errors.length + validation.warnings.length;

  return (
    <div className="sticky top-20 z-9 mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white/95 px-4 py-2.5 shadow-theme-xs backdrop-blur dark:border-gray-800 dark:bg-gray-900/95">
      <Link href={`/surveys/${survey.id}`} aria-label={t("builder.back")} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5">
        <ArrowLeftIcon className="size-5 rtl:rotate-180" />
      </Link>

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-base font-semibold text-gray-800 dark:text-white/90">{title}</span>
        <SurveyStatusBadge status={survey.status} />
        <span className="text-xs whitespace-nowrap text-gray-500 dark:text-gray-400">
          {isDraft && survey.currentVersion ? t("draftOf", { n: s.versionNo }) : t("versionShort", { n: s.versionNo })}
        </span>
        {saveLabel && (
          <span className={cn("flex items-center gap-1 text-xs whitespace-nowrap", s.saveState === "error" || s.saveState === "conflict" ? "text-red-600" : "text-gray-500 dark:text-gray-400")}>
            {s.saveState === "saving" && <Spinner className="size-3" />}
            {s.saveState === "saved" && <CheckIcon className="size-3.5 text-green-600" />}
            {saveLabel}
            {s.saveState === "error" && (
              <Button variant="link" className="text-xs" onClick={onRetrySave}>
                {t("builder.retry")}
              </Button>
            )}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!s.readOnly && (
          <div className="flex">
            <Tooltip>
              <TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("builder.undo")} disabled={s.past.length === 0} onClick={s.undo} />}>
                <UndoIcon className="size-4" />
              </TooltipTrigger>
              <TooltipContent>{t("builder.undo")} (Ctrl+Z)</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("builder.redo")} disabled={s.future.length === 0} onClick={s.redo} />}>
                <RedoIcon className="size-4" />
              </TooltipTrigger>
              <TooltipContent>{t("builder.redo")} (Ctrl+Shift+Z)</TooltipContent>
            </Tooltip>
          </div>
        )}

        <StylePopover />
        <Tooltip>
          <TooltipTrigger
            render={<Button variant={s.view === "map" ? "outline" : "ghost"} size="icon-sm" aria-label={t("builder.map")} aria-pressed={s.view === "map"} onClick={() => s.setView(s.view === "map" ? "canvas" : "map")} />}
          >
            <WorkflowIcon className="size-5" />
          </TooltipTrigger>
          <TooltipContent>{s.view === "map" ? t("builder.canvas") : t("builder.map")}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("builder.preview")} onClick={onPreview} />}>
            <EyeIcon className="size-5" />
          </TooltipTrigger>
          <TooltipContent>{t("builder.preview")}</TooltipContent>
        </Tooltip>
        <Button variant="outline" size="sm" onClick={onValidate}>
          {t("builder.validate")}
          {count > 0 && (
            <span className={cn("rounded-full px-1.5 text-xs text-white", validation.errors.length ? "bg-red-500" : "bg-amber-500")}>{count}</span>
          )}
        </Button>
        {!isDraft && canEditSurvey ? (
          <Button size="sm" onClick={onEditSurvey}>
            {t("actions.editSurvey")}
          </Button>
        ) : (
          canPublish && (
            <Button size="sm" onClick={onPublish}>
              {t("builder.publish")}
            </Button>
          )
        )}
      </div>
    </div>
  );
}
