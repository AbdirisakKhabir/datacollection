"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppSettings } from "@/field/app-settings";
import { getMeta, setMeta } from "@/field/db";
import { isUnlocked, lockKey } from "@/field/crypto";
import { translator } from "@/field/i18n";
import { requestBackgroundSync, runSync, SYNC_EVENT } from "@/field/sync";
import { cn } from "@/utils";
import AssignmentScreen from "./assignment";
import BigButton from "./big-button";
import { Ctx, pathToRoute, routeToPath, type Route } from "./context";
import Home from "./home";
import Interview from "./interview";
import Login from "./login";
import PinLock from "./pin-lock";
import SetPin from "./set-pin";
import Settings from "./settings";
import Setup from "./setup";
import SyncScreen from "./sync-screen";
import TopBar from "./top-bar";

type Phase = "loading" | "login" | "set-pin" | "locked" | "setup" | "ready";

const LOCK_IN_INTERVIEW_MS = 15 * 60_000;
const SYNC_EVERY_MS = 10 * 60_000;

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

/**
 * The field app (spec §4): a single-page app under /collect so it opens
 * from the service worker's cache with no internet.
 */
export default function FieldApp({ initialPath }: { initialPath: string }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [route, setRoute] = useState<Route>(() => pathToRoute(initialPath));
  const [language, setLanguageState] = useState("so");
  const [user, setUser] = useState<{ id: string; name: string } | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const [changingPin, setChangingPin] = useState(false);
  const hiddenAt = useRef<number | null>(null);
  const rules = useAppSettings();
  const lockMs = useRef(rules.lockMinutes * 60_000);
  useEffect(() => {
    lockMs.current = rules.lockMinutes * 60_000;
  }, [rules.lockMinutes]);
  const interviewRef = useRef(false);
  const t = useMemo(() => translator(language), [language]);

  /* ------------------------------ start ------------------------------ */

  const load = useCallback(async () => {
    const [token, u, pin, lang, setupDone, relogin] = await Promise.all([
      getMeta<string>("token"),
      getMeta<{ id: string; name: string; language?: string }>("user"),
      getMeta<unknown>("pin"),
      getMeta<string>("uiLanguage"),
      getMeta<boolean>("setupDone"),
      getMeta<boolean>("needsLogin"),
    ]);
    if (lang) setLanguageState(lang);
    else if (u?.language === "EN") setLanguageState("en");
    setUser(u ?? null);
    setNeedsLogin(Boolean(relogin));
    if (!token || !u) return setPhase("login");
    if (!pin) return setPhase(relogin ? "login" : "set-pin");
    if (!setupDone) return setPhase(isUnlocked() ? "setup" : "locked");
    if (isUnlocked()) return setPhase("ready");
    setPhase("locked");
  }, []);

  useEffect(() => {
    void load();
    setOnline(navigator.onLine);
  }, [load]);

  /* ------------------------------ routing ------------------------------ */

  const go = useCallback((r: Route) => {
    setRoute(r);
    const path = routeToPath(r);
    if (window.location.pathname !== path) window.history.pushState(null, "", path);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(pathToRoute(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /* ------------------------------ sync ------------------------------ */

  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sync = useCallback(async (): Promise<void> => {
    if (retry.current) {
      clearTimeout(retry.current);
      retry.current = null;
    }
    if (!navigator.onLine) {
      await requestBackgroundSync();
      return;
    }
    setSyncing(true);
    const r = await runSync({ reason: "app" });
    setSyncing(false);
    // A dropped connection or a sync already running elsewhere: try again soon.
    if (r.state === "error" || r.state === "busy") {
      retry.current = setTimeout(() => void sync(), r.state === "busy" ? 10_000 : 30_000);
    }
    if (r.state === "wiped" || r.state === "signed-out") {
      lockKey();
      setUser(null);
      setPhase("login");
    } else if (r.state === "login-required") {
      setNeedsLogin(true);
    }
  }, []);

  useEffect(() => {
    if (phase !== "ready") return;
    void sync();
    const onOnline = () => {
      setOnline(true);
      void sync();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const timer = setInterval(() => navigator.onLine && void sync(), SYNC_EVERY_MS);
    // A sync in the service worker (Background Sync) also updates the screens.
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(SYNC_EVENT);
      channel.onmessage = (e) => {
        if (e.data?.state === "wiped" || e.data?.state === "signed-out") {
          setUser(null);
          setPhase("login");
        }
      };
    } catch {
      /* not supported */
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(timer);
      channel?.close();
    };
  }, [phase, sync]);

  /* ------------------------------ PIN lock ------------------------------ */

  useEffect(() => {
    interviewRef.current = interviewOpen;
  }, [interviewOpen]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt.current = Date.now();
      else if (hiddenAt.current) {
        // Settings › Field app › lock after (minutes in the background); longer during an interview.
        const limit = interviewRef.current ? Math.max(LOCK_IN_INTERVIEW_MS, lockMs.current) : lockMs.current;
        if (Date.now() - hiddenAt.current > limit) {
          // Locking forgets the data key (Phase 7 §5.3).
          lockKey();
          setPhase((p) => (p === "ready" ? "locked" : p));
        }
        hiddenAt.current = null;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  /* ------------------------------ install + updates ------------------------------ */

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    let cancelled = false;
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      import("@serwist/window").then(({ Serwist }) => {
        if (cancelled) return;
        const sw = new Serwist("/serwist/sw.js", { scope: "/collect", type: "module" });
        sw.addEventListener("waiting", () => setUpdateReady(true));
        // Reload only when an update takes over, not on the first install.
        sw.addEventListener("controlling", (e) => e.isUpdate && window.location.reload());
        // Cache everything this page already loaded (it came before the worker was in control).
        const cacheLoaded = () => {
          const urls = performance
            .getEntriesByType("resource")
            .map((r) => r.name)
            .filter((u) => u.startsWith(`${location.origin}/_next/static/`) || u.startsWith(`${location.origin}/icons/`) || u.startsWith(`${location.origin}/images/`));
          sw.messageSW({ type: "CACHE_URLS", payload: { urlsToCache: [`${location.origin}/collect`, ...new Set(urls)] } });
        };
        void sw.register().then(() => navigator.serviceWorker.ready.then(cacheLoaded));
        (window as unknown as { fieldSw: typeof sw }).fieldSw = sw;
      });
    }
    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  const applyUpdate = () => {
    // Never while an interview is open (spec §5).
    if (interviewRef.current) return;
    (window as unknown as { fieldSw?: { messageSkipWaiting: () => void } }).fieldSw?.messageSkipWaiting();
  };

  const checkUpdate = async () => {
    const reg = await navigator.serviceWorker?.getRegistration("/collect");
    await reg?.update();
    return Boolean(reg?.waiting) || updateReady;
  };

  const setLanguage = useCallback((l: string) => {
    setLanguageState(l);
    void setMeta("uiLanguage", l);
  }, []);

  const ctx = { t, language, setLanguage, online, go, sync: () => void sync(), syncing, setInterviewOpen };

  /* ------------------------------ render ------------------------------ */

  if (phase === "loading") return <p className="p-6 text-base text-gray-600">{t("loading")}</p>;
  if (phase === "login") return <Login t={t} again={needsLogin} onDone={load} />;
  if (phase === "set-pin" || changingPin)
    return (
      <SetPin
        t={t}
        requireCurrent={changingPin}
        onDone={async () => {
          setChangingPin(false);
          await load();
          setPhase((await getMeta<boolean>("setupDone")) ? "ready" : "setup");
        }}
      />
    );
  if (phase === "locked") return <PinLock t={t} name={user?.name ?? ""} onUnlock={() => setPhase("ready")} onLoginAgain={() => { setNeedsLogin(true); setPhase("login"); }} />;
  if (phase === "setup") return <Setup t={t} onDone={() => setPhase("ready")} />;

  const inInterview = route.name === "interview";
  return (
    <Ctx.Provider value={ctx}>
      <div className="min-h-dvh bg-gray-50 pb-24">
        <TopBar name={user?.name ?? ""} />
        {needsLogin && (
          <div className="mx-auto max-w-xl px-4 pt-3">
            <BigButton tone="danger" onClick={() => setPhase("login")}>
              {t("login.title")}
            </BigButton>
          </div>
        )}
        {install && (
          <div className="mx-auto mt-3 max-w-xl space-y-2 rounded-2xl border-2 border-status-live bg-white p-4 px-4">
            <p className="text-lg font-bold text-gray-900">{t("install.title")}</p>
            <p className="text-base text-gray-700">{t("install.body")}</p>
            <div className="grid grid-cols-2 gap-2">
              <BigButton onClick={async () => { await install.prompt(); setInstall(null); }}>{t("install.button")}</BigButton>
              <BigButton tone="secondary" onClick={() => setInstall(null)}>{t("install.later")}</BigButton>
            </div>
          </div>
        )}
        {updateReady && (
          <div className="mx-auto mt-3 flex max-w-xl items-center gap-3 rounded-2xl bg-blue-50 p-3">
            <p className="flex-1 text-base font-medium text-blue-900">{interviewOpen ? t("update.waitInterview") : t("update.ready")}</p>
            {!interviewOpen && (
              <button type="button" onClick={applyUpdate} className="min-h-12 rounded-xl bg-blue-700 px-4 text-base font-semibold text-white">
                {t("update.apply")}
              </button>
            )}
          </div>
        )}
        <main>
          {route.name === "home" && <Home />}
          {route.name === "assignment" && <AssignmentScreen id={route.id} />}
          {route.name === "interview" && <Interview id={route.id} />}
          {route.name === "sync" && <SyncScreen />}
          {route.name === "settings" && (
            <Settings
              userName={user?.name ?? ""}
              onChangePin={() => setChangingPin(true)}
              onLoggedOut={() => {
                lockKey();
                setUser(null);
                setPhase("login");
              }}
              onCheckUpdate={checkUpdate}
            />
          )}
        </main>
        {!inInterview && (
          <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white">
            <div className="mx-auto grid max-w-xl grid-cols-3">
              {(["home", "sync", "settings"] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => go({ name } as Route)}
                  className={cn("min-h-16 text-base font-semibold", route.name === name || (name === "home" && route.name === "assignment") ? "text-status-live" : "text-gray-600")}
                >
                  {t(`nav.${name}`)}
                </button>
              ))}
            </div>
          </nav>
        )}
      </div>
    </Ctx.Provider>
  );
}
