import { route } from "@/server/http";
import { recordCspReport } from "@/server/security/csp";

/**
 * Browsers post CSP violation reports here (Phase 7 §7). Public on purpose
 * (browsers send no session), rate limited and at most 10 KB per report.
 */
export const POST = route(async (req) => {
  await recordCspReport(req);
  return new Response(null, { status: 204 });
});
