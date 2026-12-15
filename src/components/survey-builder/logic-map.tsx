"use client";

import { reachableKeys } from "@/server/survey-engine";
import { Background, Controls, MarkerType, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useTheme } from "@/context/theme-context";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { questionTitle } from "./ops";
import { useBuilder } from "./store";
import { useLogicText } from "./use-logic-text";

const RULE_COLORS = ["#7a5af8", "#ee46bc", "#0ba5ec", "#f79009", "#12b76a"];
const STEP = 110;

/** Read-only flow diagram of the default path and every logic rule. */
export default function LogicMap() {
  const t = useTranslations("surveys.map");
  const s = useBuilder();
  const logic = useLogicText();
  const { theme } = useTheme();

  const { nodes, edges } = useMemo(() => {
    const def = { versionId: "", defaultLanguage: s.defaultLanguage, languages: s.languages, texts: s.texts, questions: s.questions };
    const reachable = reachableKeys(def);
    const endY = (s.questions.length + 1) * STEP;
    const base = "rounded-xl border bg-white px-3 py-2 text-xs shadow-theme-xs dark:bg-gray-900 dark:text-white/90";

    const nodes: Node[] = [
      { id: "__start", position: { x: 0, y: 0 }, data: { label: t("start") }, type: "input", className: `${base} border-gray-300 font-semibold dark:border-gray-700` },
      ...s.questions.map((q, i) => ({
        id: q.key,
        position: { x: 0, y: (i + 1) * STEP },
        data: { label: `Q${i + 1}. ${questionTitle(q, s.language, s.defaultLanguage).slice(0, 60) || q.key}` },
        className: `${base} w-64 text-start ${reachable.has(q.key) ? "border-gray-300 dark:border-gray-700" : "border-amber-500 ring-2 ring-amber-400/40"} ${s.selectedKey === q.key ? "ring-2 ring-green-600/40" : ""}`,
      })),
      { id: "__end", position: { x: 0, y: endY }, data: { label: t("end") }, type: "output", className: `${base} border-gray-300 font-semibold dark:border-gray-700` },
    ];

    const edges: Edge[] = [];
    const gray = theme === "dark" ? "#667085" : "#98a2b3";
    if (s.questions[0]) edges.push({ id: "start", source: "__start", target: s.questions[0].key, style: { stroke: gray } });
    s.questions.forEach((q, i) => {
      let fallsThrough = true;
      q.rules.forEach((r, j) => {
        const target = r.action === "END" ? "__end" : r.targetKey;
        if (!target || !nodes.some((n) => n.id === target)) return;
        const color = RULE_COLORS[j % RULE_COLORS.length];
        edges.push({
          id: `${q.key}-r${j}`,
          source: q.key,
          target,
          label: logic.conditions(r.conditions, r.match),
          labelStyle: { fill: color, fontSize: 11, fontWeight: 600 },
          labelBgStyle: { fill: theme === "dark" ? "#101828" : "#ffffff" },
          style: { stroke: color, strokeWidth: 1.75 },
          markerEnd: { type: MarkerType.ArrowClosed, color },
          type: "smoothstep",
          pathOptions: { offset: 30 + j * 18 },
        } as Edge);
        if (r.conditions.length === 0) fallsThrough = false;
      });
      if (fallsThrough) {
        const next = s.questions[i + 1]?.key ?? "__end";
        edges.push({ id: `${q.key}-next`, source: q.key, target: next, label: t("default"), labelStyle: { fill: gray, fontSize: 10 }, style: { stroke: gray }, markerEnd: { type: MarkerType.ArrowClosed, color: gray } });
      }
    });
    return { nodes, edges };
  }, [s.questions, s.texts, s.language, s.languages, s.defaultLanguage, s.selectedKey, t, logic, theme]);

  return (
    <div className="h-[calc(100vh-15rem)] min-h-96 rounded-2xl border border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        fitViewOptions={{ minZoom: 0.85, maxZoom: 1.1 }}
        minZoom={0.3}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        forceColorMode={theme === "dark" ? "dark" : "light"}
        onNodeClick={(_, node) => {
          if (node.id.startsWith("__")) return;
          s.select(node.id);
          s.setView("canvas");
          setTimeout(() => document.getElementById(`question-${node.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
        }}
        proOptions={{ hideAttribution: true }}
      >
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
