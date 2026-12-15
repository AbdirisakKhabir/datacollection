"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { Link } from "@/i18n/navigation";
import {
  ArchiveIcon,
  CopyIcon,
  EyeIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  RefreshIcon,
  TimeIcon,
  TrashBinIcon,
  VerticalDotsIcon,
  XIcon,
} from "@/icons";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import type { SurveyListRow } from "../common/types";
import type { SurveyAction } from "../common/use-survey-actions";

const ICONS: Record<SurveyAction, React.ComponentType<{ className?: string }>> = {
  pause: PauseIcon,
  resume: PlayIcon,
  close: XIcon,
  reopen: RefreshIcon,
  unschedule: TimeIcon,
  duplicate: CopyIcon,
  archive: ArchiveIcon,
  restore: RefreshIcon,
  delete: TrashBinIcon,
};

interface RowActionsProps {
  survey: SurveyListRow;
  actions: SurveyAction[];
  onAction: (action: SurveyAction) => void;
}

export default function RowActions({ survey, actions, onAction }: RowActionsProps) {
  const t = useTranslations("surveys.actions");
  const can = useCan();
  const main = actions.filter((a) => a !== "delete" && a !== "archive");
  const danger = actions.filter((a) => a === "delete" || a === "archive");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("menu", { title: survey.title })} />}>
        <VerticalDotsIcon className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem render={<Link href={`/surveys/${survey.id}`} />}>
          <EyeIcon />
          {t("open")}
        </DropdownMenuItem>
        {can("surveys.update") && survey.status !== "ARCHIVED" && (
          <DropdownMenuItem render={<Link href={`/surveys/${survey.id}/builder`} />}>
            <PencilIcon />
            {t("edit")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem render={<Link href={`/surveys/${survey.id}/builder?preview=1`} />}>
          <PlayIcon />
          {t("preview")}
        </DropdownMenuItem>
        {main.map((a) => {
          const Icon = ICONS[a];
          return (
            <DropdownMenuItem key={a} onClick={() => onAction(a)}>
              <Icon />
              {t(a)}
            </DropdownMenuItem>
          );
        })}
        {danger.length > 0 && <DropdownMenuSeparator />}
        {danger.map((a) => {
          const Icon = ICONS[a];
          return (
            <DropdownMenuItem key={a} variant={a === "delete" ? "destructive" : "default"} onClick={() => onAction(a)}>
              <Icon />
              {t(a)}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
