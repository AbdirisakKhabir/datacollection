"use client";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LayerIcon, PlusIcon } from "@/icons";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";

interface FloatingToolbarProps {
  disabled: boolean;
  onAddQuestion: () => void;
  onAddPage: () => void;
  className?: string;
}

/** Google Forms–style side bar: add a question or a new page after the selected question. */
export default function FloatingToolbar({ disabled, onAddQuestion, onAddPage, className }: FloatingToolbarProps) {
  const t = useTranslations("surveys.builder");
  const actions = [
    { label: t("addQuestion"), icon: PlusIcon, onClick: onAddQuestion },
    { label: t("addPage"), icon: LayerIcon, onClick: onAddPage },
  ];
  return (
    <div
      role="toolbar"
      aria-label={t("toolbar")}
      className={cn("flex gap-1 rounded-xl border border-gray-200 bg-white p-1.5 shadow-theme-md dark:border-gray-800 dark:bg-gray-900", className)}
    >
      {actions.map(({ label, icon: Icon, onClick }) => (
        <Tooltip key={label}>
          <TooltipTrigger
            render={<Button variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick} className="text-gray-600 dark:text-gray-300" />}
          >
            <Icon className="size-5" />
          </TooltipTrigger>
          <TooltipContent side="left">{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
