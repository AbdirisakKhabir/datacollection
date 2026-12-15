"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { fieldDb, wipeAll, WAITING_STATES } from "@/field/db";
import { FIELD_APP_VERSION } from "@/field/version";
import { cn } from "@/utils";
import BigButton from "./big-button";
import { useField } from "./context";
import Screen from "./screen";

interface SettingsProps {
  userName: string;
  onChangePin: () => void;
  onLoggedOut: () => void;
  onCheckUpdate: () => Promise<boolean>;
}

/** Language, PIN, storage, version, update, log out (spec §4.5). */
export default function Settings({ userName, onChangePin, onLoggedOut, onCheckUpdate }: SettingsProps) {
  const { t, language, setLanguage } = useField();
  const waiting = useLiveQuery(() => fieldDb().interviews.where("syncState").anyOf(WAITING_STATES).count(), [], 0);
  const [usage, setUsage] = useState<string>("—");
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsage(`${((e.usage ?? 0) / 1_048_576).toFixed(1)} MB`));
  }, []);

  return (
    <Screen title={t("settings.title")}>
      <p className="text-base text-gray-700">
        {t("settings.user")}: <span className="font-semibold text-gray-900">{userName}</span>
      </p>
      <div className="space-y-2">
        <p className="text-base font-semibold text-gray-900">{t("settings.language")}</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            ["so", "Af-Soomaali"],
            ["en", "English"],
          ].map(([code, label]) => (
            <button key={code} type="button" onClick={() => setLanguage(code)} className={cn("min-h-12 rounded-xl border-2 text-base font-semibold", language === code ? "border-status-live bg-status-live/10 text-gray-900" : "border-gray-300 text-gray-700")}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <BigButton tone="secondary" onClick={onChangePin}>
        {t("settings.changePin")}
      </BigButton>
      <dl className="space-y-1 rounded-2xl border-2 border-gray-200 bg-white p-4 text-base">
        <div className="flex justify-between"><dt>{t("settings.storage")}</dt><dd className="font-semibold">{usage}</dd></div>
        <div className="flex justify-between"><dt>{t("settings.version")}</dt><dd className="font-semibold">{FIELD_APP_VERSION}</dd></div>
      </dl>
      <BigButton tone="secondary" onClick={async () => setNote((await onCheckUpdate()) ? t("update.ready") : t("settings.upToDate"))}>
        {t("settings.checkUpdate")}
      </BigButton>
      {note && <p className="text-base text-gray-700">{note}</p>}
      {waiting > 0 ? (
        <p className="rounded-xl bg-amber-50 p-3 text-base font-medium text-amber-900">{t("settings.logoutBlocked", { count: waiting })}</p>
      ) : (
        <BigButton
          tone="danger"
          onClick={async () => {
            if (!window.confirm(t("settings.logoutConfirm"))) return;
            await wipeAll();
            onLoggedOut();
          }}
        >
          {t("settings.logout")}
        </BigButton>
      )}
    </Screen>
  );
}
