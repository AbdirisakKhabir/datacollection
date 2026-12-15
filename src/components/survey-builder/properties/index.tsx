"use client";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslations } from "next-intl";
import { questionTitle } from "../ops";
import { useBuilder, type PropertiesTab } from "../store";
import AdvancedTab from "./advanced-tab";
import type { RegionOption } from "./condition-editor";
import DisplayTab from "./display-tab";
import LogicTab from "./logic-tab";

/** Side sheet with the less common settings of the selected question (opened from its ⋮ menu). */
export default function QuestionSettings({ regions }: { regions: RegionOption[] }) {
  const t = useTranslations("surveys");
  const s = useBuilder();
  const q = s.questions.find((x) => x.key === s.selectedKey);
  const open = Boolean(q && s.sheet);
  const n = q ? s.questions.indexOf(q) + 1 : 0;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && s.setSheet(null)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {q && (
          <>
            <SheetHeader>
              <SheetTitle>{t("builder.settingsTitle", { n })}</SheetTitle>
              <p className="truncate text-sm text-gray-500 dark:text-gray-400">{questionTitle(q, s.language, s.defaultLanguage) || t("builder.untitled")}</p>
            </SheetHeader>
            <div className="px-4 pb-6">
              <Tabs value={s.sheet ?? "logic"} onValueChange={(v) => s.setSheet(v as PropertiesTab)}>
                <TabsList className="w-full">
                  {(["logic", "display", "advanced"] as const).map((tab) => (
                    <TabsTrigger key={tab} value={tab} className="flex-1">
                      {t(`builder.tabs.${tab}`)}
                    </TabsTrigger>
                  ))}
                </TabsList>
                <TabsContent value="logic" className="pt-3">
                  <LogicTab q={q} regions={regions} />
                </TabsContent>
                <TabsContent value="display" className="pt-3">
                  <DisplayTab q={q} regions={regions} />
                </TabsContent>
                <TabsContent value="advanced" className="pt-3">
                  <AdvancedTab key={q.key} q={q} />
                </TabsContent>
              </Tabs>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
