"use client";

import { ApiError, api } from "@/lib/api-client";
import { useCallback, useEffect, useRef } from "react";
import { useBuilder } from "./store";

const DELAY_MS = 2000;

/**
 * Saves the whole draft 2 seconds after the last change, sending the
 * revision so a concurrent edit by someone else returns 409 instead of
 * being overwritten. `flush()` saves immediately (before preview/publish).
 */
export function useAutosave() {
  const changeId = useBuilder((s) => s.changeId);
  const savedChangeId = useBuilder((s) => s.savedChangeId);
  const saveState = useBuilder((s) => s.saveState);
  const inFlight = useRef<Promise<boolean> | null>(null);

  const save = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) await inFlight.current;
    const s = useBuilder.getState();
    if (s.readOnly || s.saveState === "conflict") return s.saveState !== "conflict";
    if (s.changeId === s.savedChangeId) return true;

    const run = (async () => {
      const id = s.saveStarted();
      const { surveyId, revision, texts, questions, style } = useBuilder.getState();
      try {
        const res = await api<{ revision: number }>(`/api/surveys/${surveyId}/draft`, {
          method: "PUT",
          body: { revision, texts, questions, style },
        });
        useBuilder.getState().saveSucceeded(id, res.revision);
        return true;
      } catch (e) {
        useBuilder.getState().saveFailed(e instanceof ApiError && e.status === 409);
        return false;
      }
    })();
    inFlight.current = run;
    try {
      return await run;
    } finally {
      inFlight.current = null;
    }
  }, []);

  useEffect(() => {
    if (changeId === savedChangeId || saveState === "conflict" || saveState === "error") return;
    const timer = setTimeout(() => void save(), DELAY_MS);
    return () => clearTimeout(timer);
  }, [changeId, savedChangeId, saveState, save]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const s = useBuilder.getState();
      if (!s.readOnly && s.changeId !== s.savedChangeId) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  return { flush: save, retry: save };
}
