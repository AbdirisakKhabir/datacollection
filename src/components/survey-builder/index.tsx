"use client";

import ConfirmDialog from "@/components/common/confirm-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { AlertTriangleIcon, InfoCircleIcon, LockIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import type { QuestionType } from "@/server/survey-engine";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import PreviewDialog from "../surveys/preview";
import PublishDialog from "../surveys/publish-dialog";
import type { DraftTree, RegionRef, SurveySummary } from "../surveys/common/types";
import Canvas from "./canvas";
import LogicMap from "./logic-map";
import { deleteQuestion, duplicateQuestion, incomingRefs, insertQuestion, moveQuestion, newQuestion } from "./ops";
import QuestionSettings from "./properties";
import { useBuilder } from "./store";
import TopBar from "./top-bar";
import { useAutosave } from "./use-autosave";
import { useValidation, type SurveySettings } from "./use-validation";
import ValidationPanel from "./validation-panel";

interface SurveyBuilderProps {
  survey: SurveySummary;
  tree: DraftTree;
  regions: RegionRef[];
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el?.closest("input, textarea, select, [contenteditable=true], [role=combobox], [role=listbox]"));
}

export default function SurveyBuilder({ survey, tree, regions }: SurveyBuilderProps) {
  const t = useTranslations("surveys");
  const can = useCan();
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const s = useBuilder();

  const isDraft = tree.status === "DRAFT";
  const archived = survey.status === "ARCHIVED";
  const readOnly = !isDraft || archived || !can("surveys.update");

  // (Re)initialise when a different version arrives.
  const [initFor, setInitFor] = useState<string | null>(null);
  if (initFor !== `${tree.versionId}:${readOnly}`) {
    setInitFor(`${tree.versionId}:${readOnly}`);
    s.init(tree, readOnly);
  }

  const { flush, retry } = useAutosave();
  const settings: SurveySettings = useMemo(
    () => ({
      channels: survey.channels,
      startAt: survey.startAt,
      endAt: survey.endAt,
      regionTarget: survey.regionTarget,
      regionIds: survey.regions.map((r) => r.id),
      quotas: survey.quotas.map((q) => ({ regionId: q.regionId, target: q.target })),
      responseLimit: survey.responseLimit,
    }),
    [survey],
  );
  const validation = useValidation(settings);

  const [previewOpen, setPreviewOpen] = useState(searchParams.get("preview") === "1");
  const [validateOpen, setValidateOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [toDelete, setToDelete] = useState<string | null>(null);

  /* ---------------- editing ---------------- */

  /** Adds a question after the selected one, of the same type (like Google Forms); optionally starting a new page. */
  const addQuestion = useCallback((newPage = false) => {
    const st = useBuilder.getState();
    const current = st.questions.findIndex((x) => x.key === st.selectedKey);
    const type: QuestionType = st.questions[current]?.type ?? "SINGLE_CHOICE";
    const q = newQuestion(type, st.languages, st.questions.map((x) => x.key));
    if (newPage && st.questions.length > 0) q.newPage = true;
    st.edit((c) => insertQuestion(c, q, current >= 0 ? current + 1 : undefined));
    st.setAutoKeys([...st.autoKeys, q.key]);
    st.select(q.key);
    setTimeout(() => document.getElementById(`question-${q.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }, []);

  const duplicate = useCallback((key: string) => {
    let created = key;
    useBuilder.getState().edit((c) => {
      const { content, newKey } = duplicateQuestion(c, key);
      created = newKey;
      return content;
    });
    useBuilder.getState().select(created);
  }, []);

  const confirmDelete = () => {
    if (!toDelete) return;
    const index = s.questions.findIndex((q) => q.key === toDelete);
    s.edit((c) => deleteQuestion(c, toDelete));
    const remaining = useBuilder.getState().questions;
    s.select(remaining[Math.min(index, remaining.length - 1)]?.key ?? null);
    setToDelete(null);
  };

  /* ---------------- drag and drop ---------------- */

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (e: DragEndEvent) => {
    const active = String(e.active.id);
    const over = e.over ? String(e.over.id) : null;
    if (!over || active === over) return;
    const st = useBuilder.getState();
    const from = st.questions.findIndex((q) => q.key === active);
    const to = st.questions.findIndex((q) => q.key === over);
    if (from >= 0 && to >= 0) st.edit((c) => moveQuestion(c, from, to));
  };

  /* ---------------- keyboard ---------------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useBuilder.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !isTyping(e.target)) {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return;
      const index = st.questions.findIndex((q) => q.key === st.selectedKey);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const next = st.questions[Math.max(0, Math.min(st.questions.length - 1, index + (e.key === "ArrowDown" ? 1 : -1)))];
        if (next) {
          e.preventDefault();
          st.select(next.key);
          document.getElementById(`question-${next.key}`)?.scrollIntoView({ block: "nearest" });
        }
      }
      if ((e.key === "Delete" || e.key === "Backspace") && st.selectedKey && !st.readOnly) {
        e.preventDefault();
        setToDelete(st.selectedKey);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------------- actions ---------------- */

  const openWithSave = (open: (v: boolean) => void) => async () => {
    await flush();
    open(true);
  };

  const editSurvey = async () => {
    try {
      const res = await api<{ versionNo: number }>(`/api/surveys/${survey.id}/draft`, { method: "POST" });
      toast.success(t("toasts.newVersion", { n: res.versionNo }));
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  /* ---------------- title ---------------- */

  const canEditSurvey = can("surveys.update") && !archived;
  const [title, setTitle] = useState(survey.title);
  const [savedTitle, setSavedTitle] = useState(survey.title);
  const saveTitle = async () => {
    const next = title.trim();
    if (!next || next === savedTitle) return setTitle(savedTitle);
    try {
      await api(`/api/surveys/${survey.id}`, { method: "PATCH", body: { title: next, categoryId: survey.category?.id ?? null, description: survey.description } });
      setSavedTitle(next);
      setTitle(next);
      toast.success(t("toasts.renamed"));
    } catch (e) {
      setTitle(savedTitle);
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const canPublish =
    can("surveys.publish") && !archived && (isDraft || (survey.status === "DRAFT" && Boolean(survey.currentVersion)));
  const deleteRefs = toDelete ? incomingRefs(s, toDelete) : 0;
  const deleteIndex = toDelete ? s.questions.findIndex((q) => q.key === toDelete) + 1 : 0;
  const beforeValidate = useCallback(() => flush(), [flush]);

  return (
    <DndContext id="survey-builder" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <TopBar
        survey={survey}
        title={savedTitle}
        validation={validation}
        canPublish={canPublish}
        canEditSurvey={canEditSurvey}
        isDraft={isDraft}
        onPreview={openWithSave(setPreviewOpen)}
        onValidate={() => setValidateOpen(true)}
        onPublish={() => setPublishOpen(true)}
        onEditSurvey={editSurvey}
        onRetrySave={() => void retry()}
      />

      {s.saveState === "conflict" && (
        <Alert variant="destructive" className="mb-4 px-4 py-3">
          <AlertTriangleIcon />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {t("builder.conflict")}
            <Button size="xs" variant="outline" onClick={() => window.location.reload()}>
              {t("builder.reload")}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {archived ? (
        <Alert variant="warning" className="mb-4 px-4 py-3"><LockIcon /><AlertDescription>{t("builder.archivedBanner")}</AlertDescription></Alert>
      ) : !isDraft ? (
        <Alert variant="info" className="mb-4 px-4 py-3"><InfoCircleIcon /><AlertDescription>{t("builder.readOnlyBanner", { n: tree.versionNo })}</AlertDescription></Alert>
      ) : readOnly ? (
        <Alert variant="info" className="mb-4 px-4 py-3"><InfoCircleIcon /><AlertDescription>{t("builder.readOnlyNoPermission")}</AlertDescription></Alert>
      ) : (
        (survey.status === "LIVE" || survey.status === "PAUSED") && (
          <Alert variant="warning" className="mb-4 px-4 py-3"><AlertTriangleIcon /><AlertDescription>{t("builder.liveBanner")}</AlertDescription></Alert>
        )
      )}

      {s.view === "map" ? (
        <LogicMap />
      ) : (
        <Canvas
          channels={survey.channels}
          validation={validation}
          title={title}
          canEditTitle={canEditSurvey}
          onTitleChange={setTitle}
          onTitleCommit={() => void saveTitle()}
          onAddQuestion={() => addQuestion()}
          onAddPage={() => addQuestion(true)}
          onDuplicate={duplicate}
          onDelete={setToDelete}
        />
      )}
      <QuestionSettings regions={regions} />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("builder.deleteTitle", { n: deleteIndex })}
        description={deleteRefs ? `${t("builder.deleteBody")} ${t("builder.deleteWithRules", { count: deleteRefs })}` : t("builder.deleteBody")}
        confirmLabel={t("builder.delete")}
        destructive
        onConfirm={confirmDelete}
      />
      <ValidationPanel open={validateOpen} onOpenChange={setValidateOpen} validation={validation} />
      <PreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        surveyId={survey.id}
        versionId={tree.versionId}
        defaultLanguage={s.defaultLanguage}
        regions={regions}
        questionKeys={s.questions.map((q) => q.key)}
      />
      {canPublish && (
        <PublishDialog
          open={publishOpen}
          onOpenChange={setPublishOpen}
          survey={survey}
          questionCount={s.questions.length}
          beforeValidate={beforeValidate}
        />
      )}
    </DndContext>
  );
}
