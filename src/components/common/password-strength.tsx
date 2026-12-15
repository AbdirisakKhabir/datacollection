"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PasswordCheck } from "@/shared/password-strength";
import { cn } from "@/utils";

const COLORS = ["bg-red-500", "bg-red-500", "bg-amber-500", "bg-sky-500", "bg-green-500"];

interface PasswordStrengthProps {
  password: string;
  /** The person's own name and email are never allowed inside the password. */
  name?: string | null;
  email?: string | null;
  /** Shown for "too short"; the server applies the real limit for the role. */
  minLength?: number;
}

/**
 * Strength meter with the reason (Phase 7 §3.2): the same checks as the
 * server (zxcvbn, common passwords, own name/email, "telesom"), loaded only
 * when a password is typed so the dictionaries stay out of the main bundle.
 */
export default function PasswordStrength({ password, name, email, minLength = 10 }: PasswordStrengthProps) {
  const t = useTranslations("passwordStrength");
  const [result, setResult] = useState<PasswordCheck | null>(null);

  useEffect(() => {
    let alive = true;
    if (!password) {
      setResult(null);
      return;
    }
    void import("@/shared/password-strength").then(({ checkPassword }) => {
      if (alive) setResult(checkPassword(password, { minLength, minScore: 3, name, email }));
    });
    return () => {
      alive = false;
    };
  }, [password, name, email, minLength]);

  const score = result ? (result.problems.includes("tooShort") ? 0 : result.ok ? Math.max(3, result.score) : Math.min(result.score, 2)) : 0;
  const problem = result?.problems[0];

  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn("h-1.5 rounded-full transition-colors", result && score >= step ? COLORS[score] : "bg-gray-200 dark:bg-gray-700")}
          />
        ))}
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {t("label", { level: t(`levels.${score}` as "levels.0") })}
        {problem && <span className="text-red-600 dark:text-red-400"> · {t(`problems.${problem}`, { min: minLength })}</span>}
      </p>
    </div>
  );
}
