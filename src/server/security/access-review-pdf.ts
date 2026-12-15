import type { CurrentUser } from "../authorize";
import { msg } from "../messages";
import { getSetting } from "../settings";
import { renderHtmlPdf } from "../services/report-render";
import { getReview } from "./access-reviews";
import { watermarkText } from "./exports";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** An access review as an A4 record: who reviewed whom, when, and the decision (Phase 7 §4.1). */
export async function accessReviewPdf(actor: CurrentUser, id: string) {
  const r = await getReview(id);
  const tz = await getSetting("org.timeZone");
  const fmt = (d: Date | string | null) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: tz, dateStyle: "medium", timeStyle: "short" }).format(new Date(d)) : "—");
  const t = (k: string, v?: Record<string, string | number>) => msg(`security.access.pdf.${k}`, v);
  const rows = r.items
    .map((i) => `<tr><td>${esc(i.name)}<div class="m">${esc(i.email)}</div></td><td>${esc(i.role)}</td><td>${esc(i.regions.join(", "))}</td><td>${esc(fmt(i.lastLoginAt))}</td><td><b>${esc(i.decision ? msg(`security.access.decisions.${i.decision}`) : "—")}</b>${i.note ? `<div class="m">${esc(i.note)}</div>` : ""}</td><td>${esc(i.decidedBy ?? "—")}<div class="m">${esc(fmt(i.decidedAt))}</div></td></tr>`)
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:Arial,sans-serif;font-size:10px;color:#101828}h1{font-size:18px;margin:0 0 4px}p{margin:2px 0;color:#475467}
table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #e4e7ec;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f2f4f7}.m{color:#667085;font-size:9px}
</style></head><body><h1>${esc(t("title", { name: r.name }))}</h1>
<p>${esc(t("started", { date: fmt(r.startedAt), by: r.startedBy ?? "System" }))}</p>
<p>${esc(r.completedAt ? t("completed", { date: fmt(r.completedAt) }) : t("open", { due: fmt(r.dueAt) }))}</p>
<table><thead><tr><th>${esc(t("user"))}</th><th>${esc(t("role"))}</th><th>${esc(t("regions"))}</th><th>${esc(t("lastLogin"))}</th><th>${esc(t("decision"))}</th><th>${esc(t("decidedBy"))}</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  const buffer = await renderHtmlPdf(html, t("title", { name: r.name }), await watermarkText(actor));
  return { buffer, filename: `Access review ${r.name}.pdf` };
}
