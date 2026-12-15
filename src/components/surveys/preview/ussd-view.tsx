"use client";

import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Session } from "./types";

/** A feature-phone USSD screen (182 characters) with Send / Cancel. */
export default function UssdView({ session, busy, onReply, onCancel }: { session: Session; busy: boolean; onReply: (text: string) => void; onCancel: () => void }) {
  const t = useTranslations("surveys.preview");
  const [text, setText] = useState("");
  const last = session.last;
  const screen =
    last?.kind === "end"
      ? last.thankYou
      : last
        ? [session.error, last.intro && session.path.length <= 1 && !session.error ? last.intro : null, last.rendered.text].filter(Boolean).join("\n\n")
        : (session.error ?? "…");
  const pages = last && last.kind !== "end" ? last.rendered.pageCount : 1;

  return (
    <div className="mx-auto w-72 rounded-[2rem] border-8 border-gray-800 bg-gray-800 p-3 shadow-theme-xl dark:border-gray-700">
      <div className="min-h-64 rounded-lg bg-lime-100 p-3 font-mono text-[13px] leading-snug whitespace-pre-line text-gray-900">
        {screen}
        {last && last.kind !== "end" && (
          <div className="mt-2 flex justify-between text-[10px] text-gray-600">
            <span>{t("ussdChars", { length: last.rendered.text.length })}</span>
            {pages > 1 && <span>{t("page", { n: last.page + 1, total: pages })}</span>}
          </div>
        )}
      </div>
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (session.ended || busy) return;
          onReply(text);
          setText("");
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={session.ended}
          aria-label={t("replyPlaceholder")}
          className="w-full rounded-md border-0 bg-gray-100 px-3 py-2 font-mono text-sm text-gray-900 outline-none focus:ring-2 focus:ring-lime-400"
        />
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button type="submit" size="sm" disabled={busy || session.ended}>
            {t("send")}
          </Button>
        </div>
      </form>
    </div>
  );
}
