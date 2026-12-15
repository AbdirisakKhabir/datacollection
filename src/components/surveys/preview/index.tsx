"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefreshIcon } from "@/icons";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import type { RegionRef } from "../common/types";
import PathPanel from "./path-panel";
import SmsView from "./sms-view";
import type { PreviewChannel } from "./types";
import { usePreviewSession } from "./use-preview-session";
import UssdView from "./ussd-view";
import WebForm from "../web-form";
import type { DraftTree } from "../common/types";
import { api } from "@/lib/api-client";
import { useQuery } from "@tanstack/react-query";
import type { PathStep } from "./types";

interface PreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  surveyId: string;
  versionId?: string | null;
  defaultLanguage: string;
  regions: RegionRef[];
  /** Question keys in order, for "Q3" labels in the path panel. */
  questionKeys: string[];
}

export default function PreviewDialog(props: PreviewDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-5xl">{props.open && <PreviewBody {...props} />}</DialogContent>
    </Dialog>
  );
}

function PreviewBody({ surveyId, versionId, defaultLanguage, regions, questionKeys }: PreviewDialogProps) {
  const t = useTranslations("surveys");
  const [channel, setChannel] = useState<PreviewChannel>("WEB");
  // The survey's one language (its questions' texts are stored under it).
  const language = defaultLanguage;
  const [respondent, setRespondent] = useState({ region: "", customerType: "" });
  const { session, busy, send, restart } = usePreviewSession({ surveyId, versionId, channel, language, respondent });
  const [webRun, setWebRun] = useState(0);
  const [webPath, setWebPath] = useState<PathStep[]>([]);

  // The web form runs the engine in the browser on the saved version.
  const { data: tree } = useQuery({
    queryKey: ["survey-version", surveyId, versionId],
    queryFn: async () => (await api<{ data: DraftTree }>(`/api/surveys/${surveyId}/versions/${versionId}`)).data,
    enabled: Boolean(versionId),
    staleTime: 0,
  });
  const webRespondent = useMemo(
    () => ({ language, region: respondent.region || undefined, customerType: (respondent.customerType || undefined) as "prepaid" | "postpaid" | undefined }),
    [language, respondent.region, respondent.customerType],
  );

  // SMS/USSD: start (again) whenever the channel, language or test respondent changes.
  useEffect(() => {
    if (channel !== "WEB") void restart();
  }, [restart, channel]);

  const restartAll = () => {
    setWebPath([]);
    setWebRun((n) => n + 1);
    if (channel !== "WEB") void restart();
  };

  const numberOf = (key: string) => {
    const i = questionKeys.indexOf(key);
    return i >= 0 ? `Q${i + 1}` : key;
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("preview.title")}</DialogTitle>
        <DialogDescription>{t("preview.notSaved")}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={channel} onValueChange={(v) => setChannel(v as PreviewChannel)}>
          <TabsList>
            <TabsTrigger value="WEB">{t("preview.web")}</TabsTrigger>
            <TabsTrigger value="SMS">{t("preview.sms")}</TabsTrigger>
            <TabsTrigger value="USSD">{t("preview.ussd")}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={restartAll}>
            <RefreshIcon className="size-4" />
            {t("preview.restart")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
        <div className="py-2">
          {questionKeys.length === 0 ? (
            <p className="py-20 text-center text-sm text-gray-500">{t("preview.noQuestions")}</p>
          ) : channel === "WEB" ? (
            <div className="h-[70vh] overflow-y-auto rounded-xl bg-status-live/5 p-4 custom-scrollbar dark:bg-white/2">
              {tree && (
                <WebForm
                  key={`${webRun}-${language}-${respondent.region}-${respondent.customerType}`}
                  def={tree}
                  respondent={webRespondent}
                  onPath={setWebPath}
                />
              )}
            </div>
          ) : channel === "SMS" ? (
            <SmsView session={session} busy={busy} onReply={(reply) => void send({ reply })} />
          ) : (
            <UssdView session={session} busy={busy} onReply={(reply) => void send({ reply })} onCancel={() => void restart()} />
          )}
        </div>
        <div className="space-y-6">
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-800 dark:text-white/90">{t("preview.respondent")}</h3>
            <OptionSelect
              size="sm"
              ariaLabel={t("preview.region")}
              value={respondent.region}
              onChange={(region) => setRespondent((r) => ({ ...r, region }))}
              allLabel={`${t("preview.region")}: ${t("preview.anyRegion")}`}
              options={regions.map((r) => ({ value: r.code, label: `${t("preview.region")}: ${r.name}` }))}
            />
            <OptionSelect
              size="sm"
              ariaLabel={t("preview.customerType")}
              value={respondent.customerType}
              onChange={(customerType) => setRespondent((r) => ({ ...r, customerType }))}
              allLabel={`${t("preview.customerType")}: ${t("preview.anyType")}`}
              options={(["prepaid", "postpaid"] as const).map((c) => ({ value: c, label: `${t("preview.customerType")}: ${t(`logic.customerTypes.${c}`)}` }))}
            />
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t("preview.channel")}: {t(`channels.${channel}`)}
            </p>
          </section>
          <section>
            <h3 className="mb-2 text-sm font-semibold text-gray-800 dark:text-white/90">{t("preview.path")}</h3>
            {channel === "WEB" ? (
              <PathPanel path={webPath} numberOf={numberOf} ended={webPath.at(-1)?.to === null && webPath.length > 0} />
            ) : (
              <PathPanel path={session.path} numberOf={numberOf} ended={session.ended} />
            )}
          </section>
        </div>
      </div>
    </>
  );
}
