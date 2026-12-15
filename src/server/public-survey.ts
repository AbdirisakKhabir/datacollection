import { defaultConsent, publicOverrides, publicTexts } from "@/server/public-texts";
import { clientAddress } from "./request-context";
import type { PublicOverrides } from "@/lib/public-messages";
import { createHash } from "node:crypto";
import { customAlphabet } from "nanoid";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { UAParser } from "ua-parser-js";
import { can, getCurrentUser } from "./authorize";
import { db } from "./db";
import { HttpError, NotFoundError } from "./errors";
import { limiters } from "./rate-limit";
import { DEFAULT_STYLE, type SurveyStyle } from "./survey-engine";
import { blockFor, type BlockReason } from "./services/response-recorder";
import { loadDefinition } from "./services/surveys";

/**
 * Shared plumbing for the public survey page and its API (spec §3, §10.1):
 * link lookup, the respondent's device cookie, IP hashing, rate limits,
 * bot check and test mode. Nothing here trusts the browser with a
 * response id: the resume cookie identifies the response.
 */

export const DEVICE_COOKIE = "dct_device";
export const resumeCookie = (token: string) => `dct_resume_${token}`;
const YEAR = 365 * 24 * 3600;
const WEEK = 7 * 24 * 3600;
const makeDeviceId = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 24);

/* ------------------------------ request details ------------------------------ */

export function clientIp(req: NextRequest) {
  return clientAddress(req.headers) || "unknown";
}

/** SHA-256 of the IP with a secret salt; the IP itself is never stored. */
export function ipHash(req: NextRequest) {
  const salt = process.env.IP_HASH_SALT || process.env.AUTH_SECRET || "dct";
  return createHash("sha256").update(`${salt}:${clientIp(req)}`).digest("hex");
}

/** The device cookie's id, or a new one (set it on the response with withDevice). */
export function deviceIdOf(req: NextRequest) {
  const existing = req.cookies.get(DEVICE_COOKIE)?.value;
  return existing && /^[a-z0-9]{10,32}$/.test(existing) ? { id: existing, isNew: false } : { id: makeDeviceId(), isNew: true };
}

export function deviceDetails(req: NextRequest) {
  const ua = new UAParser(req.headers.get("user-agent") ?? "").getResult();
  const type = ua.device.type === "mobile" || ua.device.type === "tablet" ? ua.device.type : "desktop";
  const browser = [ua.browser.name, ua.browser.major].filter(Boolean).join(" ") || null;
  return { deviceType: type, browser };
}

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export function setDeviceCookie(res: NextResponse, deviceId: string) {
  res.cookies.set(DEVICE_COOKIE, deviceId, { ...cookieBase, maxAge: YEAR });
}

export function setResumeCookie(res: NextResponse, token: string, resumeToken: string) {
  res.cookies.set(resumeCookie(token), resumeToken, { ...cookieBase, maxAge: WEEK });
}

export function clearResumeCookie(res: NextResponse, token: string) {
  res.cookies.set(resumeCookie(token), "", { ...cookieBase, maxAge: 0 });
}

/* ------------------------------ limits ------------------------------ */

/** 60 requests per minute per IP hash (429 with the respondent's message). */
export async function limitPublic(req: NextRequest) {
  const { success } = await limiters.publicApi.limit(ipHash(req));
  if (!success) throw new HttpError(429, (await publicTexts()).tooManyRequests);
}

export async function limitStart(req: NextRequest, surveyId: string) {
  const { success } = await limiters.publicStart.limit(`${ipHash(req)}:${surveyId}`);
  if (!success) throw new HttpError(429, (await publicTexts()).tooManyRequests);
}

/* ------------------------------ bot check ------------------------------ */

export function turnstileSiteKey() {
  return process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY : null;
}

/** Verifies a Cloudflare Turnstile token. Without keys the check is skipped. */
export async function verifyTurnstile(token: string | null | undefined, req: NextRequest) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !turnstileSiteKey()) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token, remoteip: clientIp(req) });
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

/* ------------------------------ link + survey ------------------------------ */

/** Test mode (`?test=1`) is only for signed-in users who can view surveys. */
export async function isTestRequest(req: NextRequest | URLSearchParams) {
  const params = req instanceof URLSearchParams ? req : req.nextUrl.searchParams;
  if (params.get("test") !== "1") return false;
  return can(await getCurrentUser(), "surveys.view");
}

export async function findLink(token: string) {
  if (!/^[A-Za-z0-9]{4,16}$/.test(token)) throw new NotFoundError((await publicTexts()).invalidLink);
  const link = await db.shareLink.findUnique({
    where: { token },
    include: {
      presetRegion: { select: { id: true, name: true } },
      survey: {
        include: {
          regions: { include: { region: { select: { id: true, name: true, isActive: true } } } },
        },
      },
    },
  });
  if (!link) throw new NotFoundError((await publicTexts()).invalidLink);
  return link;
}

export type LoadedLink = Awaited<ReturnType<typeof findLink>>;

export interface PublicSurveyInfo {
  token: string;
  title: string;
  /** The language the questions are written in (their texts are stored under it). */
  language: string;
  intro: string | null;
  consent: string | null;
  minutes: number;
  questionCount: number;
  style: SurveyStyle;
  ask: { region: "OFF" | "OPTIONAL" | "REQUIRED"; customerType: "OFF" | "OPTIONAL" | "REQUIRED"; phone: "OFF" | "OPTIONAL" | "REQUIRED" };
  regions: { id: string; name: string }[];
  presetRegion: string | null;
  turnstileSiteKey: string | null;
  /** Why the survey can't be answered now. */
  block: { reason: BlockReason; message: string } | null;
  isTest: boolean;
  /** Texts changed in Settings › Public survey page. */
  customTexts: PublicOverrides;
}

/** Everything the start screen needs. Doesn't record a visit. */
export async function publicInfo(link: LoadedLink, isTest: boolean): Promise<PublicSurveyInfo> {
  const survey = link.survey;
  const versionId = survey.currentVersionId;
  const def = versionId ? await loadDefinition(versionId) : null;
  const language = survey.defaultLanguage;

  let block: PublicSurveyInfo["block"] = null;
  const found = await blockFor(survey, link, isTest);
  if (found || !def) block = found ?? { reason: "invalid_link", message: (await publicTexts()).invalidLink };

  const regions =
    survey.askRegion === "OFF" || link.presetRegionId
      ? []
      : survey.regionTarget === "SELECTED"
        ? survey.regions.filter((r) => r.region.isActive).map((r) => ({ id: r.region.id, name: r.region.name }))
        : await db.region.findMany({ where: { isActive: true, type: "REGION" }, select: { id: true, name: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });

  const count = def?.questions.length ?? 0;
  const customTexts = await publicOverrides();
  return {
    customTexts,
    token: link.token,
    title: survey.title,
    language,
    intro: def?.texts[language]?.intro || null,
    consent: def?.texts[language]?.consent || (await defaultConsent()) || null,
    // About 15 seconds a question, rounded up to whole minutes.
    minutes: Math.max(1, Math.ceil((count * 15) / 60)),
    questionCount: count,
    style: def?.style ?? DEFAULT_STYLE,
    ask: { region: survey.askRegion, customerType: survey.askCustomerType, phone: survey.askPhone },
    regions,
    presetRegion: link.presetRegion?.name ?? null,
    turnstileSiteKey: survey.botCheck && !isTest ? turnstileSiteKey() : null,
    block,
    isTest,
  };
}

/** The respondent's response for this link, from the resume cookie. */
export async function responseFromCookie(req: NextRequest, link: LoadedLink) {
  const resumeToken = req.cookies.get(resumeCookie(link.token))?.value;
  if (!resumeToken) return null;
  return db.response.findFirst({
    where: { resumeToken, surveyId: link.surveyId, deletedAt: null },
    select: { id: true, status: true, language: true, isTest: true },
  });
}

/** 404 when the cookie has no response (the page then shows the start screen). */
export async function requireResponse(req: NextRequest, link: LoadedLink) {
  const r = await responseFromCookie(req, link);
  if (!r) throw new NotFoundError((await publicTexts()).invalidLink);
  return r;
}

export function publicJson(data: unknown, init?: ResponseInit) {
  const res = NextResponse.json({ data }, init);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
