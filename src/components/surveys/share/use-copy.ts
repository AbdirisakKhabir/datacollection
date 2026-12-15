"use client";

import { useToast } from "@/components/ui/toast";
import { useTranslations } from "next-intl";

/** Copies text and confirms with a toast. */
export function useCopy() {
  const t = useTranslations("share");
  const toast = useToast();
  return async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };
}
