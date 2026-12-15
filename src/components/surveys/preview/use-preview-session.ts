"use client";

import { api } from "@/lib/api-client";
import type { AnswerValue } from "@/server/survey-engine";
import { useCallback, useRef, useState } from "react";
import { emptySession, type PreviewChannel, type PreviewResponse, type Session } from "./types";

interface Options {
  surveyId: string;
  versionId?: string | null;
  channel: PreviewChannel;
  language: string;
  respondent: { region: string; customerType: string };
}

/** Drives one preview session through POST /preview/next. Nothing is saved. */
export function usePreviewSession(o: Options) {
  const [session, setSession] = useState<Session>(emptySession);
  const [busy, setBusy] = useState(false);
  // Latest session for the async call; updated together with the state.
  const ref = useRef<Session>(session);
  const commit = (next: Session) => {
    ref.current = next;
    setSession(next);
  };

  const call = useCallback(
    async (input: { reply?: string; value?: AnswerValue | null; restart?: boolean }) => {
      const s = input.restart ? emptySession() : ref.current;

      setBusy(true);
      try {
        const res = await api<PreviewResponse>(`/api/surveys/${o.surveyId}/preview/next`, {
          method: "POST",
          body: {
            versionId: o.versionId ?? null,
            answers: s.answers,
            respondent: {
              region: o.respondent.region || null,
              customerType: o.respondent.customerType || null,
            },
            currentKey: s.currentKey,
            channel: o.channel,
            language: o.language,
            reply: input.reply,
            value: input.value,
            page: s.page,
            ussdSelections: s.ussdSelections,
            ussdStage: s.ussdStage,
          },
        });
        commit(((): Session => {
          const next: Session = { ...s, error: null, last: res };
          if (input.reply !== undefined && s.currentKey) next.messages = [...next.messages, { from: "you", text: input.reply }];
          if (res.kind === "end") {
            next.ended = true;
            next.answers = res.answers;
            next.path = [...next.path, res.step];
            next.messages = [...next.messages, { from: "telesom", text: res.thankYou }];
            return next;
          }
          next.page = res.page;
          next.ussdSelections = res.ussdSelections;
          next.ussdStage = res.ussdStage;
          if (res.kind === "retry") {
            next.error = res.retryMessage ?? null;
            next.messages = [...next.messages, { from: "telesom", text: res.retryMessage ?? "" }];
            return next;
          }
          next.currentKey = res.key;
          next.answers = res.answers;
          if (res.step) next.path = [...next.path, res.step];
          if (res.intro) next.messages = [...next.messages, { from: "telesom", text: res.intro }];
          next.messages = [
            ...next.messages,
            { from: "telesom", text: res.rendered.text, length: res.rendered.length, parts: res.rendered.smsParts },
          ];
          return next;
        })());
      } catch (e) {
        commit({ ...ref.current, error: e instanceof Error ? e.message : String(e) });
      } finally {
        setBusy(false);
      }
    },
    [o.surveyId, o.versionId, o.channel, o.language, o.respondent.region, o.respondent.customerType],
  );

  const restart = useCallback(() => call({ restart: true }), [call]);

  return { session, busy, send: call, restart };
}
