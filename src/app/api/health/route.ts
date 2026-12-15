import { NextResponse } from "next/server";
import { db } from "@/server/db";

/**
 * Public health check for Nginx, Docker and uptime monitoring (spec §8.1).
 * No data in the answer: 200 when the database answers, 503 otherwise.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const version = process.env.APP_VERSION || "1.0.0";
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", version }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "error", version }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
