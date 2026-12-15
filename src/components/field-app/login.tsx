"use client";

import Image from "next/image";
import { useState } from "react";
import { applyDownload } from "@/field/sync";
import { getMeta, setMeta } from "@/field/db";
import { afterLogin } from "@/field/crypto";
import { FIELD_APP_VERSION } from "@/field/version";
import type { T } from "@/field/i18n";
import BigButton from "./big-button";

interface LoginProps {
  t: T;
  /** Data stays on the phone; this is a re-login to send it. */
  again: boolean;
  onDone: () => void;
}

function deviceName() {
  const ua = navigator.userAgent;
  const model = /Android [\d.]+; ([^;)]+)/.exec(ua)?.[1]?.trim();
  const browser = /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${model ?? (/(iPhone|iPad)/.exec(ua)?.[1] ?? "Phone")} – ${browser}`.slice(0, 120);
}

/** First login (needs internet): Phase 1 rules, then the phone is registered. */
export default function Login({ t, again, onDone }: LoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!navigator.onLine) return setError(t("login.offline"));
    setBusy(true);
    setError(null);
    try {
      // Phase 7 §5.3: a re-login (e.g. forgotten PIN) first gets the old device's key,
      // with the old token and this login, so unsent interviews can still be opened.
      let previousKey: string | null = null;
      const oldToken = again ? await getMeta<string>("token") : null;
      if (oldToken) {
        const k = await fetch("/api/field/unwrap-key", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${oldToken}` },
          body: JSON.stringify({ email, password }),
        }).catch(() => null);
        if (k?.ok) previousKey = ((await k.json().catch(() => ({}))) as { wrapKey?: string }).wrapKey ?? null;
      }
      const res = await fetch("/api/field/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, deviceName: deviceName(), appVersion: FIELD_APP_VERSION, replaceDeviceId: (await getMeta<string>("deviceId")) ?? null }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.code === "must_change_password" ? t("login.mustChange") : (body.message ?? t("errors.generic")));
        return;
      }
      await setMeta("token", body.token);
      await setMeta("deviceId", body.deviceId);
      await setMeta("user", body.user);
      await setMeta("needsLogin", false);
      await setMeta("pinFailures", 0);
      await afterLogin(body.wrapKey, previousKey);
      await applyDownload(body);
      onDone();
    } catch {
      setError(t("errors.network"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-8">
      <Image src="/images/logo/telesom-logo.png" alt="Telesom" width={390} height={215} priority unoptimized className="mx-auto h-16 w-auto" />
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t("login.title")}</h1>
        <p className="mt-1 text-base text-gray-700">{again ? t("login.again") : t("login.subtitle")}</p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-base font-medium text-gray-900">
          {t("login.email")}
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 block min-h-12 w-full rounded-xl border-2 border-gray-300 px-4 text-lg focus:border-status-live focus:ring-0" />
        </label>
        <label className="block text-base font-medium text-gray-900">
          {t("login.password")}
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 block min-h-12 w-full rounded-xl border-2 border-gray-300 px-4 text-lg focus:border-status-live focus:ring-0" />
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-base text-red-700">
            {error}
          </p>
        )}
        <BigButton type="submit" disabled={busy}>
          {busy ? t("login.sending") : t("login.submit")}
        </BigButton>
      </form>
    </main>
  );
}
