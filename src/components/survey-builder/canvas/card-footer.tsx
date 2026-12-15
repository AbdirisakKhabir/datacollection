"use client";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, CopyIcon, EyeIcon, GearIcon, GitBranchIcon, LayerIcon, TextIcon, TrashBinIcon, VerticalDotsIcon } from "@/icons";
import type { QuestionDef } from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { setPageBreak, updateQuestion } from "../ops";
import { useBuilder } from "../store";

interface CardFooterProps {
  q: QuestionDef;
  index: number;
  total: number;
  showHelp: boolean;
  onToggleHelp: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (to: number) => void;
}

function IconAction({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="ghost" size="icon" aria-label={label} onClick={onClick} className="text-gray-500 dark:text-gray-400" />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Duplicate · Delete | Required ⋮ — the bottom row of the question being edited. */
export default function CardFooter({ q, index, total, showHelp, onToggleHelp, onDuplicate, onDelete, onMove }: CardFooterProps) {
  const t = useTranslations("surveys");
  const s = useBuilder();
  const id = `required-${q.key}`;

  return (
    <div className="mt-6 flex flex-wrap items-center justify-end gap-1 border-t border-gray-200 pt-3 dark:border-gray-800">
      {!s.readOnly && (
        <>
          <IconAction label={t("builder.duplicate")} onClick={onDuplicate}>
            <CopyIcon className="size-5" />
          </IconAction>
          <IconAction label={t("builder.delete")} onClick={onDelete}>
            <TrashBinIcon className="size-5" />
          </IconAction>
          <span className="mx-2 h-8 w-px bg-gray-200 dark:bg-gray-800" />
        </>
      )}
      <label htmlFor={id} className="flex items-center gap-2 px-2 text-sm text-gray-700 dark:text-gray-300">
        {t("builder.required")}
        <Switch id={id} checked={q.isRequired} disabled={s.readOnly} onCheckedChange={(on) => s.edit((c) => updateQuestion(c, q.key, { isRequired: on }))} />
      </label>

      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t("builder.more")} className="text-gray-500 dark:text-gray-400" />}>
          <VerticalDotsIcon className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          <DropdownMenuItem disabled={s.readOnly} onClick={onToggleHelp}>
            <TextIcon />
            <span className="flex-1">{t("builder.description")}</span>
            {showHelp && <CheckIcon className="size-4" />}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => s.setSheet("logic")}>
            <GitBranchIcon />
            {t("builder.logicMenu")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => s.setSheet("display")}>
            <EyeIcon />
            {t("builder.displayMenu")}
          </DropdownMenuItem>
          {index > 0 && (
            <DropdownMenuItem disabled={s.readOnly} onClick={() => s.edit((c) => setPageBreak(c, q.key, !q.newPage))}>
              <LayerIcon />
              {q.newPage ? t("pages.remove") : t("pages.add")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={s.readOnly || index === 0} onClick={() => onMove(index - 1)}>
            <ArrowUpIcon />
            {t("builder.moveUp")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={s.readOnly || index === total - 1} onClick={() => onMove(index + 1)}>
            <ArrowDownIcon />
            {t("builder.moveDown")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => s.setSheet("advanced")}>
            <GearIcon />
            {t("builder.advancedMenu")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
