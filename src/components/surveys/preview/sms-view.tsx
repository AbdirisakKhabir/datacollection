"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SendIcon } from "@/icons";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { Session } from "./types";

/** Chat view: messages from Telesom on the left, the tester's replies on the right. */
export default function SmsView({ session, busy, onReply }: { session: Session; busy: boolean; onReply: (text: string) => void }) {
  const t = useTranslations("surveys.preview");
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [session.messages.length]);

  return (
    <div className="mx-auto flex h-[36rem] w-80 flex-col rounded-[2.5rem] border-8 border-gray-800 bg-gray-50 shadow-theme-xl dark:border-gray-700 dark:bg-gray-950">
      <div className="rounded-t-[2rem] border-b border-gray-200 bg-white px-5 py-3 text-center text-sm font-semibold dark:border-gray-800 dark:bg-gray-900 dark:text-white">{t("telesom")}</div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3 custom-scrollbar">
        {session.messages.map((m, i) => (
          <div key={i} className={cn("flex flex-col", m.from === "you" ? "items-end" : "items-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-line", m.from === "you" ? "bg-status-live text-white" : "bg-white text-gray-800 shadow-theme-xs dark:bg-gray-800 dark:text-gray-100")}>
              {m.text}
            </div>
            {m.length !== undefined && m.parts != null && (
              <span className="mt-0.5 text-[10px] text-gray-400">{t("smsCount", { length: m.length, parts: m.parts })}</span>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form
        className="flex gap-2 rounded-b-[2rem] border-t border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
        onSubmit={(e) => {
          e.preventDefault();
          if (session.ended || busy) return;
          onReply(text);
          setText("");
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("replyPlaceholder")} disabled={session.ended} aria-label={t("replyPlaceholder")} className="h-9" />
        <Button type="submit" size="icon-sm" disabled={busy || session.ended} aria-label={t("send")}>
          <SendIcon className="size-4" />
        </Button>
      </form>
    </div>
  );
}
