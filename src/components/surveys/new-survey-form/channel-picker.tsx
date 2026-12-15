"use client";

import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { CHANNELS, COMING_SOON_CHANNELS, type Channel } from "@/server/survey-engine";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { CHANNEL_ICONS } from "../common/channel-icons";

interface ChannelPickerProps {
  value: Channel[];
  onChange: (value: Channel[]) => void;
  disabled?: boolean;
}

/** Channel checkboxes with a one-line explanation each. */
export default function ChannelPicker({ value, onChange, disabled }: ChannelPickerProps) {
  const t = useTranslations("surveys");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {CHANNELS.map((c) => {
        const Icon = CHANNEL_ICONS[c];
        const checked = value.includes(c);
        return (
          <label
            key={c}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
              checked
                ? "border-brand-300 bg-brand-50/50 dark:border-brand-500/40 dark:bg-brand-500/10"
                : "border-gray-200 hover:border-gray-300 dark:border-gray-800 dark:hover:border-gray-700",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            <Checkbox
              id={`channel-${c}`}
              className="mt-0.5"
              checked={checked}
              disabled={disabled}
              onCheckedChange={(on) => onChange(on ? [...value, c] : value.filter((x) => x !== c))}
            />
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-white/90">
                <Icon className="size-4 text-gray-500 dark:text-gray-400" />
                {t(`channels.${c}`)}
                {COMING_SOON_CHANNELS.includes(c) && (
                  <Badge size="sm" color="warning">
                    {t("comingSoon")}
                  </Badge>
                )}
              </span>
              <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">{t(`channelHelp.${c}`)}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
