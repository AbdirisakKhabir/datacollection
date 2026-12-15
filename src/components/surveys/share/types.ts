import type { ShareSourceValue } from "@/lib/validation/share-link";

/** A share link as the API returns it (dates as ISO strings). */
export interface ShareLinkRow {
  id: string;
  surveyId: string;
  token: string;
  url: string;
  name: string;
  source: ShareSourceValue;
  presetRegion: { id: string; name: string; code: string } | null;
  isActive: boolean;
  expiresAt: string | null;
  status: "ACTIVE" | "OFF" | "EXPIRED";
  visits: number;
  starts: number;
  completes: number;
  completionRate: number;
  responsesCount: number;
  createdBy: { id: string; name: string };
  createdAt: string;
}
