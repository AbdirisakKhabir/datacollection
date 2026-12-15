"use client";

import { Button } from "@/components/ui/button";
import { PlusIcon } from "@/icons";
import { DEFAULT_STYLE, pageIndexes, type Channel, type SurveyDefinition } from "@/server/survey-engine";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useTranslations } from "next-intl";
import { FONT_CLASS } from "../../surveys/survey-fonts";
import { moveQuestion, setPageBreak, setSurveyText } from "../ops";
import { useBuilder } from "../store";
import type { ValidationState } from "../use-validation";
import FloatingToolbar from "./floating-toolbar";
import FormHeader from "./form-header";
import PageDivider from "./page-divider";
import QuestionCard from "./question-card";
import TextCard from "./text-card";

interface CanvasProps {
  channels: Channel[];
  validation: ValidationState;
  title: string;
  canEditTitle: boolean;
  onTitleChange: (value: string) => void;
  onTitleCommit: () => void;
  onAddQuestion: () => void;
  onAddPage: () => void;
  onDuplicate: (key: string) => void;
  onDelete: (key: string) => void;
}

/** One centred column of cards: title, questions, thank-you — like Google Forms. */
export default function Canvas({ channels, validation, title, canEditTitle, onTitleChange, onTitleCommit, onAddQuestion, onAddPage, onDuplicate, onDelete }: CanvasProps) {
  const t = useTranslations("surveys.builder");
  const s = useBuilder();
  const def: SurveyDefinition = {
    versionId: "",
    defaultLanguage: s.defaultLanguage,
    languages: s.languages,
    texts: s.texts,
    questions: s.questions,
  };
  const pageOf = pageIndexes(def);
  const pageCount = new Set(pageOf.values()).size;
  const fontClass = FONT_CLASS[(s.style ?? DEFAULT_STYLE).fontFamily];
  const own = (field: "intro" | "thankYou") => s.texts[s.language]?.[field] ?? "";
  const base = (field: "intro" | "thankYou") => (s.language === s.defaultLanguage ? "" : (s.texts[s.defaultLanguage]?.[field] ?? ""));

  return (
    <>
      <div className="mx-auto flex max-w-4xl gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <FormHeader
            title={title}
            canEditTitle={canEditTitle}
            onTitleChange={onTitleChange}
            onTitleCommit={onTitleCommit}
            intro={own("intro")}
            introFallback={base("intro")}
            readOnly={s.readOnly}
            fontClass={fontClass}
            onIntroChange={(v) => s.edit((c) => setSurveyText(c, s.language, "intro", v), `intro:${s.language}`)}
          />

          <SortableContext items={s.questions.map((q) => q.key)} strategy={verticalListSortingStrategy}>
            {s.questions.map((q, i) => (
              <div key={q.key} className="space-y-3">
                {pageCount > 1 && (i === 0 || q.newPage) && (
                  <PageDivider
                    page={pageOf.get(q.key)! + 1}
                    total={pageCount}
                    removable={i > 0 && !s.readOnly}
                    onRemove={() => s.edit((c) => setPageBreak(c, q.key, false))}
                  />
                )}
                <QuestionCard
                  question={q}
                  index={i}
                  total={s.questions.length}
                  selected={s.selectedKey === q.key}
                  channels={channels}
                  issues={validation.byQuestion.get(q.key) ?? []}
                  def={def}
                  fontClass={fontClass}
                  onSelect={() => s.select(q.key)}
                  onDuplicate={() => onDuplicate(q.key)}
                  onDelete={() => onDelete(q.key)}
                  onMove={(to) => s.edit((c) => moveQuestion(c, i, to))}
                />
              </div>
            ))}
          </SortableContext>

          {s.questions.length === 0 && (
            <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-10 text-center dark:border-gray-700 dark:bg-gray-900">
              <p className="text-base font-medium text-gray-800 dark:text-white/90">{t("emptyTitle")}</p>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("emptyBody")}</p>
              {!s.readOnly && (
                <Button className="mt-4" onClick={onAddQuestion}>
                  <PlusIcon className="size-4" />
                  {t("addQuestion")}
                </Button>
              )}
            </div>
          )}

          <TextCard
            id="survey-thank-you"
            label={t("thankYou")}
            value={own("thankYou")}
            fallback={base("thankYou")}
            placeholder={t("thankYouPlaceholder")}
            readOnly={s.readOnly}
            onChange={(v) => s.edit((c) => setSurveyText(c, s.language, "thankYou", v), `thank:${s.language}`)}
          />
        </div>

        {!s.readOnly && (
          <div className="hidden w-12 shrink-0 lg:block">
            <FloatingToolbar disabled={s.readOnly} onAddQuestion={onAddQuestion} onAddPage={onAddPage} className="sticky top-28 flex-col" />
          </div>
        )}
      </div>
      {!s.readOnly && (
        <FloatingToolbar disabled={s.readOnly} onAddQuestion={onAddQuestion} onAddPage={onAddPage} className="fixed end-4 bottom-4 z-99 lg:hidden" />
      )}
    </>
  );
}
