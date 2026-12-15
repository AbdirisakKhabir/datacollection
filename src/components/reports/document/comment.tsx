import { Fragment } from "react";

/** Author comment: plain text with **bold** and "- " bullet lines only. */
export function RichComment({ text }: { text: string }) {
  const bold = (line: string) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>));
  const blocks: { bullets: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-•]\s+/.test(line);
    const last = blocks.at(-1);
    if (last && last.bullets === bullet) last.lines.push(bullet ? line.replace(/^\s*[-•]\s+/, "") : line);
    else blocks.push({ bullets: bullet, lines: [bullet ? line.replace(/^\s*[-•]\s+/, "") : line] });
  }
  return (
    <div className="space-y-1.5 text-sm text-gray-800">
      {blocks.map((b, i) =>
        b.bullets ? (
          <ul key={i} className="list-disc space-y-0.5 ps-5">
            {b.lines.map((l, j) => (
              <li key={j}>{bold(l)}</li>
            ))}
          </ul>
        ) : (
          b.lines.filter((l) => l.trim()).map((l, j) => <p key={`${i}-${j}`}>{bold(l)}</p>)
        ),
      )}
    </div>
  );
}

export default function CommentBox({ text }: { text?: string }) {
  if (!text?.trim()) return null;
  return (
    <div className="mt-3 rounded-lg border-s-4 border-status-live bg-status-live/10 px-4 py-3 break-inside-avoid">
      <RichComment text={text} />
    </div>
  );
}
