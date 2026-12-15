"use client";

import { CloudUploadIcon, XIcon } from "@/icons";
import { gridCell, optionLabel, questionText, scaleRange, textMaxLength, type AnswerValue, type QuestionDef, type SurveyDefinition } from "@/shared/survey-engine";
import { cn } from "@/utils";
import { useRef, useState } from "react";
import FormattedText from "../formatted-text";
import { Box, Radio, ring, type QuestionLabels } from "./question-parts";

/** A file the respondent sent (the id goes into the answer). */
export interface UploadedFile {
  id: string;
  name: string;
  size: number;
}

export type Uploader = (file: File) => Promise<UploadedFile>;

interface InputProps {
  def: SurveyDefinition;
  q: QuestionDef;
  language: string;
  id: string;
  value: AnswerValue | undefined;
  labels: QuestionLabels;
  onChange: (value: AnswerValue | undefined) => void;
}

const line =
  "w-full border-0 border-b border-gray-300 bg-transparent px-0 py-1.5 text-sm text-gray-800 focus:border-b-2 focus:border-status-live focus:ring-0 dark:border-gray-600 dark:text-gray-100";

export function ParagraphInput({ q, id, value, labels, onChange }: InputProps) {
  return (
    <textarea
      id={id}
      rows={2}
      maxLength={textMaxLength(q)}
      value={typeof value === "string" ? value : ""}
      placeholder={labels.yourAnswer}
      aria-labelledby={`${id}-label`}
      onChange={(e) => onChange(e.target.value || undefined)}
      className={cn("field-sizing-content min-h-16 resize-none", line)}
    />
  );
}

export function DropdownInput({ def, q, language, id, value, labels, onChange }: InputProps) {
  return (
    <select
      id={id}
      value={typeof value === "string" ? value : ""}
      aria-labelledby={`${id}-label`}
      onChange={(e) => onChange(e.target.value || undefined)}
      className="w-full max-w-sm rounded-md border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 focus:border-status-live focus:ring-2 focus:ring-status-live/30 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
    >
      <option value="">{labels.choose}</option>
      {q.options.map((o) => (
        <option key={o.key} value={o.key}>
          {optionLabel(def, o, language).replace(/\*\*|__|~~/g, "")}
        </option>
      ))}
    </select>
  );
}

export function LinearScaleInput({ def, q, language, id, value, onChange }: InputProps) {
  const { min, max } = scaleRange(q);
  const text = questionText(def, q, language);
  const points = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <div role="radiogroup" aria-labelledby={`${id}-label`} className="flex max-w-full items-end gap-2 overflow-x-auto pb-1 sm:gap-3">
      {text.lowLabel && <FormattedText text={text.lowLabel} className="shrink-0 pb-0.5 text-xs text-gray-600 dark:text-gray-400" />}
      {points.map((n) => (
        <label key={n} className="flex cursor-pointer flex-col items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400">
          {n}
          <button type="button" role="radio" aria-checked={value === n} aria-label={String(n)} onClick={() => onChange(n)} className={cn("rounded-full", ring)}>
            <Radio checked={value === n} />
          </button>
        </label>
      ))}
      {text.highLabel && <FormattedText text={text.highLabel} className="shrink-0 pb-0.5 text-xs text-gray-600 dark:text-gray-400" />}
    </div>
  );
}

/** Rows × columns: one answer per row (radio) or several (tick boxes). */
export function GridInput({ def, q, language, id, value, onChange }: InputProps) {
  const multi = q.type === "CHECKBOX_GRID";
  const cells = Array.isArray(value) ? value : [];
  const toggle = (row: string, column: string) => {
    const cell = gridCell(row, column);
    if (multi) return onChange(cells.includes(cell) ? cells.filter((c) => c !== cell) : [...cells, cell]);
    onChange([...cells.filter((c) => !c.startsWith(`${row}:`)), cell]);
  };
  return (
    <div className="max-w-full overflow-x-auto">
      <table className="w-full min-w-max border-separate border-spacing-y-1 text-sm" aria-labelledby={`${id}-label`}>
        <thead>
          <tr>
            <th />
            {q.options.map((c) => (
              <th key={c.key} scope="col" className="px-2 pb-1 text-center text-xs font-normal text-gray-600 dark:text-gray-400">
                <FormattedText text={optionLabel(def, c, language)} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(q.rows ?? []).map((r) => {
            const rowLabel = optionLabel(def, r, language);
            return (
              <tr key={r.key} role={multi ? "group" : "radiogroup"} aria-label={rowLabel} className="bg-gray-50 dark:bg-white/3">
                <th scope="row" className="rounded-s-md px-3 py-2.5 text-start font-normal text-gray-800 dark:text-gray-200">
                  <FormattedText text={rowLabel} />
                </th>
                {q.options.map((c, i) => {
                  const on = cells.includes(gridCell(r.key, c.key));
                  return (
                    <td key={c.key} className={cn("px-2 text-center", i === q.options.length - 1 && "rounded-e-md")}>
                      <button
                        type="button"
                        role={multi ? "checkbox" : "radio"}
                        aria-checked={on}
                        aria-label={`${rowLabel}: ${optionLabel(def, c, language)}`}
                        onClick={() => toggle(r.key, c.key)}
                        className={cn("inline-flex rounded-full p-1", ring)}
                      >
                        {multi ? <Box checked={on} /> : <Radio checked={on} />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function DateInput({ id, value, onChange }: InputProps) {
  return (
    <input
      id={id}
      type="date"
      value={typeof value === "string" ? value : ""}
      aria-labelledby={`${id}-label`}
      onChange={(e) => onChange(e.target.value || undefined)}
      className={cn("max-w-xs", line)}
    />
  );
}

export function TimeInput({ id, value, onChange }: InputProps) {
  return (
    <input
      id={id}
      type="time"
      value={typeof value === "string" ? value : ""}
      aria-labelledby={`${id}-label`}
      onChange={(e) => onChange(e.target.value || undefined)}
      className={cn("max-w-40", line)}
    />
  );
}

const sizeText = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

interface FileInputProps extends InputProps {
  upload?: Uploader;
  /** Names of files already in the answer (when coming back to the page). */
  known?: Record<string, UploadedFile>;
}

/** Pick files; each is uploaded at once and its id joins the answer. */
export function FileInput({ q, id, value, labels, onChange, upload, known }: FileInputProps) {
  const ids = Array.isArray(value) ? value : [];
  const max = q.maxSelections ?? 1;
  const [files, setFiles] = useState<Record<string, UploadedFile>>(known ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const pick = async (list: FileList | null) => {
    if (!list?.length || !upload) return;
    setError(null);
    setBusy(true);
    let next = [...ids];
    try {
      for (const file of [...list].slice(0, max - ids.length)) {
        const stored = await upload(file);
        setFiles((f) => ({ ...f, [stored.id]: stored }));
        next = [...next, stored.id];
        onChange(next);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      {ids.length > 0 && (
        <ul className="space-y-1.5">
          {ids.map((fid, i) => (
            <li key={fid} className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2 text-sm dark:border-gray-700">
              <span className="min-w-0 flex-1 truncate text-gray-800 dark:text-gray-200">{files[fid]?.name ?? `${labels.file} ${i + 1}`}</span>
              {files[fid] && <span className="shrink-0 text-xs text-gray-500">{sizeText(files[fid].size)}</span>}
              <button
                type="button"
                aria-label={`${labels.removeFile}: ${files[fid]?.name ?? i + 1}`}
                onClick={() => onChange(ids.filter((x) => x !== fid).length ? ids.filter((x) => x !== fid) : undefined)}
                className={cn("rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-white/5", ring)}
              >
                <XIcon className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {ids.length < max && (
        <>
          <input
            ref={picker}
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            multiple={max - ids.length > 1}
            className="sr-only"
            disabled={!upload || busy}
            aria-labelledby={`${id}-label`}
            onChange={(e) => void pick(e.target.files)}
          />
          <label
            htmlFor={id}
            className={cn(
              "inline-flex items-center gap-2 rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-status-live dark:border-gray-600",
              upload && !busy ? "cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5" : "cursor-not-allowed opacity-60",
            )}
          >
            <CloudUploadIcon className="size-5" />
            {busy ? labels.uploading : labels.addFile}
          </label>
        </>
      )}
      <p className="text-xs text-gray-500 dark:text-gray-400">{upload ? labels.fileHint : labels.uploadUnavailable}</p>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
