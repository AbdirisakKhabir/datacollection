"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { renderQuestion, type Channel, type Issue, type SurveyDefinition } from "@/server/survey-engine";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { useIssueText } from "../surveys/common/use-issue-text";

const SHOWN: Channel[] = ["WEB", "SMS", "USSD", "FIELD"];

interface ChannelBadgesProps {
  questionKey: string;
  channels: Channel[];
  issues: Issue[];
  def: SurveyDefinition;
  language: string;
}

/** Web / SMS / USSD / Field badges: amber for a warning, red for an error. */
export default function ChannelBadges({ questionKey, channels, issues, def, language }: ChannelBadgesProps) {
  const t = useTranslations("surveys");
  const issueText = useIssueText();
  const generalError = issues.some((i) => i.severity === "error" && !i.channel);

  return (
    <div className="flex flex-wrap gap-1">
      {SHOWN.filter((c) => channels.includes(c)).map((channel) => {
        const own = issues.filter((i) => i.channel === channel);
        const error = own.some((i) => i.severity === "error") || generalError;
        const warning = !error && own.length > 0;
        let detail: string | null = null;
        if (channel === "SMS" && def.questions.some((q) => q.key === questionKey)) {
          const r = renderQuestion(def, questionKey, language, "SMS");
          detail = t("props.sms", { length: r.length, parts: r.smsParts ?? 1 });
        }
        if (channel === "USSD" && def.questions.some((q) => q.key === questionKey)) {
          const r = renderQuestion(def, questionKey, language, "USSD");
          detail = t("preview.ussdChars", { length: r.length });
        }
        const reasons = own.map(issueText);
        return (
          <Tooltip key={channel}>
            <TooltipTrigger
              render={<span />}
              className={cn(
                "inline-flex h-5.5 cursor-default items-center rounded-md px-1.5 text-[11px] font-semibold",
                error
                  ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
                  : warning
                    ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                    : "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-400",
              )}
            >
              {t(`channels.${channel}`)}
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {reasons.length ? reasons.join(" ") : t("validation.channelOk", { channel: t(`channels.${channel}`) })}
              {detail && <span className="mt-1 block opacity-80">{detail}</span>}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
