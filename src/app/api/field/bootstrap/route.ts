import { fieldRoute } from "@/server/field-route";
import { fieldDownload } from "@/server/services/field-sync";

/** Everything a fresh phone needs (spec §7.2). */
export const GET = fieldRoute(async (_req, { user }) => fieldDownload(user));
