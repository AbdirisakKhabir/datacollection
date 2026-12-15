"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";

/**
 * Turns a react-hook-form error into FieldError's `errors` prop.
 * Zod messages are keys in the `validation` namespace; server messages are
 * already text and pass through unchanged.
 */
export function useFieldError() {
  const t = useTranslations("validation");
  return useCallback(
    (error?: { message?: string }) => {
      const message = error?.message;
      if (!message) return undefined;
      return [{ message: t.has(message) ? t(message) : message }];
    },
    [t],
  );
}
