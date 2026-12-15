"use client";

import { useEffect } from "react";

/**
 * The profile language differs from the page language (e.g. first page
 * after sign-in, or the language was changed on another device): set the
 * locale cookie and reload once.
 */
export default function LocaleSync({ want, have }: { want: string; have: string }) {
  useEffect(() => {
    if (want === have) return;
    document.cookie = `NEXT_LOCALE=${want}; path=/; max-age=${365 * 86_400}; samesite=lax`;
    // At most one reload per page, so a locale that can't be applied never loops.
    try {
      if (sessionStorage.getItem("dct-locale-sync") === want) return;
      sessionStorage.setItem("dct-locale-sync", want);
    } catch {
      /* storage blocked: still reload once */
    }
    window.location.reload();
  }, [want, have]);
  return null;
}
