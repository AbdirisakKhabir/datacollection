"use client";

import { create } from "zustand";
import type { DraftTree } from "../surveys/common/types";
import { renameKey, slugKey, type Content } from "./ops";

export type SaveState = "idle" | "pending" | "saving" | "saved" | "error" | "conflict";
/** Tabs of the question settings sheet (logic, display conditions, advanced). */
export type PropertiesTab = "logic" | "display" | "advanced";

const HISTORY_LIMIT = 50;
/** Edits with the same coalesce key within this window are one undo step. */
const COALESCE_MS = 1200;

interface BuilderState extends Content {
  surveyId: string;
  versionNo: number;
  defaultLanguage: string;
  languages: string[];
  language: string;
  readOnly: boolean;
  revision: number;
  /** Bumped on every edit; autosave watches it. */
  changeId: number;
  /** changeId that was last saved successfully. */
  savedChangeId: number;
  saveState: SaveState;
  savedAt: Date | null;
  selectedKey: string | null;
  /** Open question settings sheet tab, or null when closed. */
  sheet: PropertiesTab | null;
  view: "canvas" | "map";
  /** Keys created automatically and not yet edited by hand (renamed from the English text). */
  autoKeys: string[];
  past: Content[];
  future: Content[];
  lastCoalesce: { key: string; at: number } | null;

  init: (tree: DraftTree, readOnly: boolean) => void;
  edit: (recipe: (c: Content) => Content, coalesceKey?: string) => void;
  undo: () => void;
  redo: () => void;
  /** Selects a question; with a tab, also opens its settings sheet. */
  select: (key: string | null, tab?: PropertiesTab) => void;
  setSheet: (tab: PropertiesTab | null) => void;
  setView: (view: "canvas" | "map") => void;
  setAutoKeys: (keys: string[]) => void;
  saveStarted: () => number;
  saveSucceeded: (changeId: number, revision: number) => void;
  saveFailed: (conflict: boolean) => void;
}

const snapshot = (s: Content): Content => ({ texts: s.texts, questions: s.questions, style: s.style });

export const useBuilder = create<BuilderState>()((set, get) => ({
  surveyId: "",
  versionNo: 1,
  defaultLanguage: "so",
  languages: ["so"],
  language: "so",
  readOnly: true,
  revision: 0,
  changeId: 0,
  savedChangeId: 0,
  saveState: "idle",
  savedAt: null,
  selectedKey: null,
  sheet: null,
  view: "canvas",
  autoKeys: [],
  past: [],
  future: [],
  lastCoalesce: null,
  texts: {},
  questions: [],
  style: null,

  init: (tree, readOnly) =>
    set({
      surveyId: tree.surveyId,
      versionNo: tree.versionNo,
      defaultLanguage: tree.defaultLanguage,
      languages: tree.languages,
      // One language per survey: the one the questions are written in.
      language: tree.defaultLanguage,
      readOnly,
      revision: tree.revision,
      texts: tree.texts,
      questions: tree.questions,
      style: tree.style ?? null,
      changeId: 0,
      savedChangeId: 0,
      saveState: "idle",
      savedAt: null,
      selectedKey: get().surveyId === tree.surveyId ? get().selectedKey : (tree.questions[0]?.key ?? null),
      past: [],
      future: [],
      autoKeys: [],
      lastCoalesce: null,
    }),

  edit: (recipe, coalesceKey) => {
    const state = get();
    if (state.readOnly) return;
    const next = recipe(snapshot(state));
    if (next.questions === state.questions && next.texts === state.texts && next.style === state.style) return;
    const now = Date.now();
    const merge =
      coalesceKey && state.lastCoalesce?.key === coalesceKey && now - state.lastCoalesce.at < COALESCE_MS;
    set({
      ...next,
      past: merge ? state.past : [...state.past, snapshot(state)].slice(-HISTORY_LIMIT),
      future: [],
      changeId: state.changeId + 1,
      saveState: "pending",
      lastCoalesce: coalesceKey ? { key: coalesceKey, at: now } : null,
    });
  },

  undo: () => {
    const { past, future, readOnly } = get();
    if (readOnly || past.length === 0) return;
    const previous = past[past.length - 1];
    set((s) => ({
      ...previous,
      past: past.slice(0, -1),
      future: [snapshot(s), ...future].slice(0, HISTORY_LIMIT),
      changeId: s.changeId + 1,
      saveState: "pending",
      lastCoalesce: null,
      selectedKey: previous.questions.some((q) => q.key === s.selectedKey) ? s.selectedKey : (previous.questions[0]?.key ?? null),
    }));
  },

  redo: () => {
    const { past, future, readOnly } = get();
    if (readOnly || future.length === 0) return;
    const next = future[0];
    set((s) => ({
      ...next,
      past: [...past, snapshot(s)].slice(-HISTORY_LIMIT),
      future: future.slice(1),
      changeId: s.changeId + 1,
      saveState: "pending",
      lastCoalesce: null,
      selectedKey: next.questions.some((q) => q.key === s.selectedKey) ? s.selectedKey : (next.questions[0]?.key ?? null),
    }));
  },

  select: (key, tab) => {
    const s = get();
    const leaving = s.selectedKey;
    // A new question takes its key from the English text once you move on from it
    // (not while typing, so the card being edited never changes key under the user).
    if (leaving && leaving !== key && s.autoKeys.includes(leaving)) {
      const text = s.questions.find((q) => q.key === leaving)?.texts.en?.text?.trim();
      const next = text ? slugKey(text, s.questions.filter((q) => q.key !== leaving).map((q) => q.key)) : leaving;
      if (next !== leaving) {
        s.edit((c) => renameKey(c, leaving, next));
        set({ autoKeys: s.autoKeys.map((k) => (k === leaving ? next : k)) });
      }
    }
    set((st) => ({ selectedKey: key, sheet: tab ?? (key === st.selectedKey ? st.sheet : null) }));
  },
  setSheet: (sheet) => set({ sheet }),
  setView: (view) => set({ view }),
  setAutoKeys: (autoKeys) => set({ autoKeys }),

  saveStarted: () => {
    set({ saveState: "saving" });
    return get().changeId;
  },
  saveSucceeded: (changeId, revision) =>
    set((s) => ({
      revision,
      savedChangeId: changeId,
      savedAt: new Date(),
      saveState: s.changeId === changeId ? "saved" : "pending",
    })),
  saveFailed: (conflict) => set({ saveState: conflict ? "conflict" : "error" }),
}));
