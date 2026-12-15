import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { ForbiddenError, HttpError, NotFoundError, ValidationError } from "./errors";
import { randomBytes, randomUUID } from "node:crypto";
import { logger } from "./logger";
import { msg, validationMsg } from "./messages";
import { checkOrigin } from "./security/csrf";
import { strictDeep } from "./security/strict";

type Ctx<P> = { params: Promise<P> };
type Handler<P> = (req: NextRequest, ctx: Ctx<P>) => Promise<Response>;

function zodToErrors(error: ZodError): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    if (issue.code === "unrecognized_keys") {
      // Strict bodies (Phase 7 §6.1): name each unknown field.
      for (const k of issue.keys) (errors[[...issue.path, k].join(".")] ??= []).push(msg("validation.unknownField"));
      continue;
    }
    const key = issue.path.join(".") || "_";
    (errors[key] ??= []).push(validationMsg(issue.message));
  }
  return errors;
}

function isUniqueViolation(e: unknown): e is { code: string; meta?: { target?: unknown } } {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

export function errorResponse(error: unknown, requestId?: string): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json(
      {
        message: error.message,
        ...(error.errors ? { errors: error.errors } : {}),
        ...(error.extra ?? {}),
      },
      { status: error.status },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { message: msg("api.validationFailed"), errors: zodToErrors(error) },
      { status: 422 },
    );
  }
  if (isUniqueViolation(error)) {
    const target = String(error.meta?.target ?? "");
    const field = target.includes("email") ? "email" : target.includes("phone") ? "phone" : "name";
    return NextResponse.json(
      { message: msg("api.validationFailed"), errors: { [field]: [msg("api.alreadyUsed")] } },
      { status: 422 },
    );
  }
  // Never leak stack traces, SQL, paths or library names (Phase 7 §6.5): a short
  // error id for the user, the details in the server log under the same id.
  const errorId = newErrorId();
  logger.error({ err: error, requestId, errorId }, "unhandled error");
  return NextResponse.json({ message: msg("api.serverErrorId", { id: errorId }), errorId }, { status: 500 });
}

const ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** "7F3K2": 5 characters people can read out on the phone. */
export function newErrorId() {
  return [...randomBytes(5)].map((b) => ID_ALPHABET[b % ID_ALPHABET.length]).join("");
}

/* ------------------------------ request checks (Phase 7 §6) ------------------------------ */

const MB = 1024 * 1024;
/** Body size limits; Nginx has the same ones. */
export function bodyLimit(path: string): number {
  // File upload answers: the size setting (at most 10 MB) is checked again on the bytes.
  if (/^\/api\/(public\/s\/[^/]+\/files|field\/files)$/.test(path)) return 11 * MB;
  if (/^\/api\/field\/(sync|login|register)/.test(path)) return 2 * MB;
  if (/^\/api\/(settings\/logo|regions\/map|surveys\/[^/]+\/translations\/import)/.test(path)) return 5 * MB;
  if (path === "/api/security/csp-report") return 10 * 1024;
  return MB;
}

/** Params that hold record ids: checked before any database call. */
const ID_PARAM = /^(id|sid|itemId|[a-z]+Id)$/;
/** cuid (and the few seeded slug ids such as "cat_customer_satisfaction"). */
export const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Paths that never use the session cookie, or must keep working in an emergency. */
const NO_SESSION = /^\/api\/(public|field|cron|auth|health|security\/csp-report)(\/|$)/;
const ALWAYS_WRITABLE = /^\/api\/(me\/logout|auth\/step-up|security\/emergency|account\/sessions)(\/|$)/;

async function checkRequest(req: NextRequest, params: Record<string, unknown>) {
  const path = req.nextUrl.pathname;
  for (const [k, v] of Object.entries(params)) {
    if (ID_PARAM.test(k) && typeof v === "string" && !SAFE_ID.test(v)) throw new NotFoundError(msg("api.notFound"));
  }
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > bodyLimit(path)) throw new HttpError(413, msg("api.bodyTooLarge"));
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  if (!NO_SESSION.test(path) && !checkOrigin(req)) throw new ForbiddenError(msg("api.badOrigin"), { code: "BAD_ORIGIN" });
  if (!NO_SESSION.test(path) && !ALWAYS_WRITABLE.test(path)) {
    const { assertWritable, isOn } = await import("./security/emergency");
    if (await isOn("read_only")) {
      const { getCurrentUser } = await import("./authorize");
      await assertWritable(await getCurrentUser().catch(() => null));
    }
  }
}

/** Wraps a Route Handler so thrown errors become the standard JSON shape, and logs the request. */
export function route<P = Record<string, never>>(handler: Handler<P>): Handler<P> {
  return async (req, ctx) => {
    const started = Date.now();
    const requestId = req.headers.get("x-request-id") ?? randomUUID();
    let res: Response;
    try {
      await checkRequest(req, ((await ctx?.params) ?? {}) as Record<string, unknown>);
      res = await handler(req, ctx);
    } catch (error) {
      res = errorResponse(error, requestId);
    }
    void logRequest(req, res.status, Date.now() - started, requestId);
    return res;
  };
}

/** One JSON line per API request (never bodies, query strings or tokens). */
async function logRequest(req: NextRequest, status: number, ms: number, requestId: string) {
  if (process.env.NODE_ENV === "test") return;
  let userId: string | null = null;
  try {
    // Reads the session cookie only (no database).
    const { auth } = await import("./auth");
    userId = (await auth())?.userId || null;
  } catch {
    /* no session */
  }
  const line = { requestId, method: req.method, route: req.nextUrl.pathname, status, ms, userId };
  if (status >= 500) logger.error(line, "request failed");
  else logger.info(line, "request");
}

/** Parses the JSON body; unknown fields are rejected (422) unless `strict: false`. */
export async function parseBody<T extends ZodType>(req: NextRequest, schema: T, options: { strict?: boolean } = {}) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ValidationError({ _: [msg("api.invalidJson")] });
  }
  return (options.strict === false ? schema : strictDeep(schema)).parse(json) as import("zod").output<T>;
}

export function parseQuery<T extends ZodType>(req: NextRequest, schema: T) {
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  return schema.parse(params) as import("zod").output<T>;
}

export const json = NextResponse.json;
