import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ChatIcon, GlobeIcon, MicrophoneIcon, SmartphoneIcon, UserIcon, WhatsappIcon } from "@/icons";
import type { Channel } from "@/server/survey-engine";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";

export const CHANNEL_ICONS: Record<Channel, React.ComponentType<{ className?: string }>> = {
  WEB: GlobeIcon,
  SMS: ChatIcon,
  USSD: SmartphoneIcon,
  FIELD: UserIcon,
  WHATSAPP: WhatsappIcon,
  IVR: MicrophoneIcon,
};

/** Small channel icons with the name on hover. */
export default function ChannelIcons({ channels, className }: { channels: Channel[]; className?: string }) {
  const t = useTranslations("surveys.channels");
  return (
    <span className={cn("flex items-center gap-1.5", className)}>
      {channels.map((c) => {
        const Icon = CHANNEL_ICONS[c];
        return (
          <Tooltip key={c}>
            <TooltipTrigger
              render={<span aria-label={t(c)} />}
              className="flex size-7 items-center justify-center rounded-md bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-300"
            >
              <Icon className="size-4" />
            </TooltipTrigger>
            <TooltipContent>{t(c)}</TooltipContent>
          </Tooltip>
        );
      })}
    </span>
  );
}
