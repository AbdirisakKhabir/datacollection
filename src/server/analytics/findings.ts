/**
 * Key findings (spec §5.2): plain sentences from simple rules, no AI.
 * Pure: takes computed results and a message function.
 */
import type { QuestionResult } from "@/lib/analytics-types";

export interface GroupScore {
  label: string;
  value: number;
  n: number;
}

export interface FindingsInput {
  questions: QuestionResult[];
  npsByRegion: GroupScore[];
  csatByCustomerType: GroupScore[];
  /** Minimum answers before a group is compared. */
  minGroup?: number;
}

export type Say = (key: string, params: Record<string, string | number>) => string;

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export function keyFindings(input: FindingsInput, say: Say, max = 6): string[] {
  const out: string[] = [];
  const min = input.minGroup ?? 10;

  const nps = input.questions.find((q) => q.type === "NPS" && q.nps);
  if (nps?.nps) out.push(say("npsOverall", { score: signed(nps.nps.score), n: nps.nps.n, promoters: Math.round(nps.nps.promotersPct) }));
  const rating = input.questions.find((q) => q.type === "RATING" && q.csat != null);
  if (rating && rating.csat != null) out.push(say("csatOverall", { csat: rating.csat, question: rating.text, average: rating.average ?? "–" }));

  for (const q of input.questions.filter((x) => (x.type === "SINGLE_CHOICE" || x.type === "DROPDOWN") && x.answered > 0 && x.options?.length).slice(0, 3)) {
    const top = [...q.options!].sort((a, b) => b.count - a.count)[0];
    if (top.pct != null) out.push(say("topOption", { pct: Math.round(top.pct), option: top.label, question: q.text }));
  }

  const regions = input.npsByRegion.filter((g) => g.n >= min).sort((a, b) => b.value - a.value);
  if (regions.length >= 2 && regions[0].value !== regions[regions.length - 1].value) {
    out.push(say("npsHighestRegion", { region: regions[0].label, score: signed(regions[0].value) }));
    const low = regions[regions.length - 1];
    out.push(say("npsLowestRegion", { region: low.label, score: signed(low.value) }));
  }

  const types = input.csatByCustomerType.filter((g) => g.n >= min);
  const prepaid = types.find((g) => g.label === "prepaid");
  const postpaid = types.find((g) => g.label === "postpaid");
  if (prepaid && postpaid && Math.abs(prepaid.value - postpaid.value) >= 5) {
    out.push(
      say(postpaid.value < prepaid.value ? "postpaidLess" : "postpaidMore", { postpaid: postpaid.value, prepaid: prepaid.value }),
    );
  }
  return out.slice(0, max);
}
