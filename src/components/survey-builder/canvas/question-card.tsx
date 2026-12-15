"use client";

import { Textarea } from "@/components/ui/textarea";
import { AlertTriangleIcon, CloudUploadIcon, GitBranchIcon, GripVerticalIcon, OctagonAlertIcon } from "@/icons";
import { scaleRange, type Channel, type Issue, type QuestionDef, type SurveyDefinition } from "@/server/survey-engine";
import { cn } from "@/utils";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useIssueText } from "../../surveys/common/use-issue-text";
import FormattedText from "../../surveys/formatted-text";
import ChannelBadges from "../channel-badges";
import FormattingToolbar from "../formatting-toolbar";
import { changeType } from "../ops";
import { useBuilder } from "../store";
import { useLogicText } from "../use-logic-text";
import { useQuestionText } from "../use-question-text";
import AnswerEditor from "./answer-editor";
import CardFooter from "./card-footer";
import { ChoiceMark } from "./choice-options";
import TypeSelect from "./type-select";

interface QuestionCardProps {
  question: QuestionDef;
  index: number;
  total: number;
  selected: boolean;
  channels: Channel[];
  issues: Issue[];
  def: SurveyDefinition;
  fontClass: string;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (to: number) => void;
}

/** One question: a compact preview, or (when selected) edited in place like Google Forms. */
export default function QuestionCard(props: QuestionCardProps) {
  const { question: q, selected, onSelect } = props;
  const t = useTranslations("surveys.builder");
  const readOnly = useBuilder((s) => s.readOnly);
  const hasError = props.issues.some((i) => i.severity === "error");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: q.key, disabled: readOnly });

  return (
    <div
      ref={setNodeRef}
      id={`question-${q.key}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      onClick={selected ? undefined : onSelect}
      className={cn(
        "group relative rounded-xl border bg-white px-6 pt-2 pb-5 shadow-theme-xs transition-shadow dark:bg-gray-900",
        selected
          ? "border-gray-200 border-s-4 border-s-telesom-blue shadow-theme-md dark:border-gray-800 dark:border-s-telesom-blue-light"
          : cn("cursor-pointer hover:shadow-theme-sm", hasError ? "border-red-300 dark:border-red-500/40" : "border-gray-200 dark:border-gray-800"),
        isDragging && "z-10 shadow-theme-lg",
      )}
    >
      <div className="flex h-5 justify-center">
        {!readOnly && (
          <button
            type="button"
            className="cursor-grab touch-none rounded px-2 text-gray-300 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing dark:text-gray-600"
            aria-label={t("drag")}
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
          >
            <GripVerticalIcon className="size-4 rotate-90" />
          </button>
        )}
      </div>
      {selected ? <Editor {...props} /> : <Preview {...props} />}
    </div>
  );
}

function LogicSummary({ q }: { q: QuestionDef }) {
  const t = useTranslations("surveys");
  const logic = useLogicText();
  const s = useBuilder();
  if (!q.rules.length && !q.displayConditions?.conditions.length) return null;
  return (
    <div className="mt-4 space-y-1">
      {q.displayConditions?.conditions.length ? (
        <button type="button" onClick={() => s.select(q.key, "display")} className="block text-start text-xs text-sky-600 hover:underline dark:text-sky-400">
          {t("display.onlyIf")} {logic.conditions(q.displayConditions.conditions, q.displayConditions.match)}
        </button>
      ) : null}
      {q.rules.map((r, i) => (
        <button key={i} type="button" onClick={() => s.select(q.key, "logic")} className="flex items-center gap-1 text-start text-xs text-violet-600 hover:underline dark:text-violet-400">
          <GitBranchIcon className="size-3.5" />
          {logic.rule(r)}
        </button>
      ))}
    </div>
  );
}

function Editor({ question: q, index, total, issues, fontClass, onDuplicate, onDelete, onMove }: QuestionCardProps) {
  const t = useTranslations("surveys");
  const s = useBuilder();
  const issueText = useIssueText();
  const { own, base, other, setText, placeholder } = useQuestionText(q);
  const [helpOpen, setHelpOpen] = useState(false);
  const showHelp = helpOpen || Boolean(own.helpText) || Boolean(other && base.helpText);
  const textId = `q-text-${q.key}`;
  const helpId = `q-help-${q.key}`;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <Textarea
            id={textId}
            variant="filled"
            rows={1}
            autoFocus={!own.text}
            value={own.text ?? ""}
            readOnly={s.readOnly}
            aria-label={t("props.text")}
            placeholder={placeholder("text", t("builder.untitled"))}
            onChange={(e) => setText("text", e.target.value)}
            className={cn("min-h-12 resize-none py-3 text-base field-sizing-content", fontClass)}
          />
          {!s.readOnly && (
            <div className="mt-1 flex justify-end">
              <FormattingToolbar targetId={textId} value={own.text ?? ""} onChange={(v) => setText("text", v)} disabled={s.readOnly} />
            </div>
          )}
        </div>
        <TypeSelect value={q.type} disabled={s.readOnly} onChange={(type) => s.edit((c) => changeType(c, q.key, type, s.languages))} />
      </div>

      {showHelp && (
        <div className="mt-2">
          <Textarea
            id={helpId}
            variant="underline"
            rows={1}
            value={own.helpText ?? ""}
            readOnly={s.readOnly}
            aria-label={t("props.help")}
            placeholder={placeholder("helpText", t("builder.description"))}
            onChange={(e) => setText("helpText", e.target.value)}
            className="min-h-9 resize-none py-1.5 field-sizing-content"
          />
        </div>
      )}

      <div className="mt-5">
        <AnswerEditor q={q} />
      </div>

      <LogicSummary q={q} />

      {issues.length > 0 && (
        <ul className="mt-4 space-y-1">
          {issues.map((issue, i) => (
            <li key={i} className={cn("flex items-start gap-1.5 text-xs", issue.severity === "error" ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-300")}>
              {issue.severity === "error" ? <OctagonAlertIcon className="mt-px size-3.5 shrink-0" /> : <AlertTriangleIcon className="mt-px size-3.5 shrink-0" />}
              {issueText(issue)}
            </li>
          ))}
        </ul>
      )}

      <CardFooter
        q={q}
        index={index}
        total={total}
        showHelp={showHelp}
        onToggleHelp={() => {
          if (showHelp) {
            setHelpOpen(false);
            if (own.helpText) setText("helpText", "");
          } else {
            setHelpOpen(true);
            setTimeout(() => document.getElementById(helpId)?.focus(), 0);
          }
        }}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
        onMove={onMove}
      />
    </div>
  );
}

function Preview({ question: q, index, channels, issues, def, fontClass }: QuestionCardProps) {
  const t = useTranslations("surveys");
  const { language, defaultLanguage } = useBuilder();
  const own = q.texts[language]?.text;
  const fallback = q.texts[defaultLanguage]?.text;
  const help = q.texts[language]?.helpText || q.texts[defaultLanguage]?.helpText;
  const isGrid = q.type === "CHOICE_GRID" || q.type === "CHECKBOX_GRID";
  const label = (o: { labels: Record<string, string> }) => o.labels[language] || o.labels[defaultLanguage] || "";
  const choices = isGrid
    ? []
    : q.type === "YES_NO"
      ? [q.texts[language]?.lowLabel || t("logic.yes"), q.texts[language]?.highLabel || t("logic.no")]
      : q.options.map(label);
  const line = "w-1/2 min-w-48 border-b border-dotted border-gray-300 pb-1 text-sm text-gray-400 dark:border-gray-600 dark:text-gray-500";
  const textPreview: Partial<Record<string, string>> = {
    TEXT: t("builder.shortAnswer"),
    NUMBER: t("builder.numberAnswer"),
    PARAGRAPH: t("builder.longAnswer"),
    DATE: t("builder.dateAnswer"),
    TIME: t("builder.timeAnswer"),
  };
  const scale = q.type === "LINEAR_SCALE" ? scaleRange(q) : null;
  const points =
    q.type === "RATING"
      ? [1, 2, 3, 4, 5]
      : q.type === "NPS"
        ? Array.from({ length: 11 }, (_, i) => i)
        : scale
          ? Array.from({ length: scale.max - scale.min + 1 }, (_, i) => scale.min + i)
          : null;

  return (
    <div>
      <p className={cn("text-base text-gray-800 dark:text-white/90", fontClass, !own && "text-gray-400 italic dark:text-gray-500")}>
        <span className="me-1 text-gray-400 dark:text-gray-500">{index + 1}.</span>
        <FormattedText text={own || fallback || t("builder.untitled")} />
        {q.isRequired && <span className="ms-1 text-red-500">*</span>}
      </p>
      {help && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{help}</p>}

      <div className="mt-4">
        {choices.length > 0 && (
          <ul className="space-y-2.5">
            {choices.slice(0, 6).map((c, i) => (
              <li key={i} className="flex items-center gap-3 text-sm text-gray-700 dark:text-gray-300">
                <ChoiceMark multiple={q.type === "MULTIPLE_CHOICE"} kind={q.type === "DROPDOWN" ? "number" : undefined} n={i + 1} />
                <FormattedText className={cn("truncate", fontClass)} text={c || "—"} />
              </li>
            ))}
            {choices.length > 6 && <li className="ps-7 text-xs text-gray-400">+{choices.length - 6}</li>}
          </ul>
        )}
        {textPreview[q.type] && <p className={line}>{textPreview[q.type]}</p>}
        {q.type === "FILE_UPLOAD" && (
          <span className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400">
            <CloudUploadIcon className="size-4" />
            {t("builder.addFile")}
          </span>
        )}
        {isGrid && (
          <div className="overflow-x-auto">
            <table className="text-sm text-gray-700 dark:text-gray-300">
              <thead>
                <tr>
                  <th />
                  {q.options.slice(0, 6).map((o) => (
                    <th key={o.key} className="px-3 pb-2 text-center font-normal">
                      <FormattedText className={fontClass} text={label(o) || "—"} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(q.rows ?? []).slice(0, 6).map((r) => (
                  <tr key={r.key}>
                    <td className="py-1.5 pe-4">
                      <FormattedText className={fontClass} text={label(r) || "—"} />
                    </td>
                    {q.options.slice(0, 6).map((o) => (
                      <td key={o.key} className="px-3 text-center">
                        <span className="inline-flex">
                          <ChoiceMark multiple={q.type === "CHECKBOX_GRID"} />
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {points && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            {q.texts[language]?.lowLabel && <span className="me-1">{q.texts[language]?.lowLabel}</span>}
            {points.map((p) => (
              <span key={p} className="flex size-7 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600">
                {p}
              </span>
            ))}
            {q.texts[language]?.highLabel && <span className="ms-1">{q.texts[language]?.highLabel}</span>}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 empty:hidden">
        <ChannelBadges questionKey={q.key} channels={channels} issues={issues} def={def} language={language} />
      </div>
      <LogicSummary q={q} />
    </div>
  );
}
