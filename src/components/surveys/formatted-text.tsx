import { parseFormatting } from "@/server/survey-engine";
import { cn } from "@/utils";

/** Shows **bold**, *italic* and __underline__ markers as formatting. */
export default function FormattedText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className}>
      {parseFormatting(text).map((s, i) =>
        s.bold || s.italic || s.underline ? (
          <span key={i} className={cn(s.bold && "font-bold", s.italic && "italic", s.underline && "underline underline-offset-2")}>
            {s.text}
          </span>
        ) : (
          s.text
        ),
      )}
    </span>
  );
}
