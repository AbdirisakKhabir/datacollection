"use client";

import { RelativeTime } from "@/components/common/date-time";
import { Link } from "@/i18n/navigation";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import type { NotificationRow } from "./types";

/** One notification: unread dot, title, body, type and time; opens its link. */
export default function NotificationItem({ n, onOpen, compact = false }: { n: NotificationRow; onOpen: (n: NotificationRow) => void; compact?: boolean }) {
  const t = useTranslations("notifications");
  const content = (
    <div className="flex gap-3">
      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand-500")} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm text-gray-800 dark:text-white/90", !n.readAt && "font-semibold")}>{n.title}</p>
        {n.body && <p className={cn("mt-0.5 text-xs text-gray-600 dark:text-gray-400", compact && "line-clamp-2")}>{n.body}</p>}
        <p className="mt-1 text-xs text-gray-400">
          {t(`types.${n.type}`)} · <RelativeTime value={n.createdAt} />
        </p>
      </div>
    </div>
  );
  const cls = "block w-full rounded-lg px-3 py-2.5 text-start hover:bg-gray-50 dark:hover:bg-white/5";
  return n.link ? (
    <Link href={n.link} className={cls} onClick={() => onOpen(n)}>
      {content}
    </Link>
  ) : (
    <button type="button" className={cls} onClick={() => onOpen(n)}>
      {content}
    </button>
  );
}
