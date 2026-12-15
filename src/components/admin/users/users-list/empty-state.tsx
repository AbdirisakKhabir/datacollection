import { Button } from "@/components/ui/button";
import { SearchIcon } from "@/icons";
import { useTranslations } from "next-intl";

export default function EmptyState({ onClear }: { onClear: () => void }) {
  const t = useTranslations("users");
  const tc = useTranslations("common");
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400">
        <SearchIcon className="size-6" />
      </span>
      <p className="font-medium text-gray-800 dark:text-white/90">{t("empty")}</p>
      <p className="mt-1 mb-5 text-sm text-gray-500 dark:text-gray-400">{t("emptyHint")}</p>
      <Button variant="outline" onClick={onClear}>
        {tc("clearFilters")}
      </Button>
    </div>
  );
}
