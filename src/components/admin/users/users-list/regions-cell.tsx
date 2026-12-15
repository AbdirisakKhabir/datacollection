import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTranslations } from "next-intl";
import type { UserRow } from "../types";

export default function RegionsCell({ user }: { user: UserRow }) {
  const t = useTranslations("users");
  if (user.regionScope === "ALL") {
    return <span className="text-gray-500 dark:text-gray-400">{t("allRegions")}</span>;
  }
  const shown = user.regions.slice(0, 2).map((r) => r.name).join(", ");
  const rest = user.regions.slice(2);
  return (
    <span className="text-gray-700 dark:text-gray-300">
      {shown}
      {rest.length > 0 && (
        <Tooltip>
          <TooltipTrigger className="ms-1 cursor-default rounded-md bg-gray-100 px-1.5 text-xs text-gray-600 dark:bg-white/5 dark:text-gray-400">
            {t("moreRegions", { count: rest.length })}
          </TooltipTrigger>
          <TooltipContent>{rest.map((r) => r.name).join(", ")}</TooltipContent>
        </Tooltip>
      )}
    </span>
  );
}
