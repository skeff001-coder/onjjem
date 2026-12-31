// Clean white emails that match the white onjjem.com look (Dec 2026).
// Used by the gift reminders, the cartoon downloads and the time capsules.
import crypto from "node:crypto";
import { getUncachableStripeClient } from "../stripeClient";

export const SITE = "https://onjjem.com";
export const CONTACT = "onjjemgifts@gmail.com";
const RED = "#d6304a";

export const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

export const p = (html: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#3c4043">${html}</p>`;

export const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 22px"><tr><td style="background:${RED};border-radius:8px"><a href="${esc(href)}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">${esc(label)}</a></td></tr></table>`;

export const codeBox = (code: string, small: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;background:#fbeef0;border:1px solid #f3c6ce;border-radius:12px"><tr><td style="padding:18px 20px;text-align:center">
    <div style="font-size:15px;color:#1a1a1a;margin:0 0 8px">Your own 10% off code</div>
    <div style="font-size:26px;font-weight:800;letter-spacing:.08em;color:${RED};margin:0 0 8px">${esc(code)}</div>
    <div style="font-size:13px;line-height:1.5;color:#5f6368">${small}</div></td></tr></table>`;

export function lightEmail(o: { preheader: string; heading: string; body: string; footer: string }): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ONJJEM</title></head>
<body style="margin:0;padding:0;background:#f7f6f4">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#f7f6f4">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6f4"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
    <tr><td align="center" style="padding:0 0 18px"><a href="${SITE}"><img src="${SITE}/img/onjjem-logo.png" width="150" alt="ONJJEM personalised gifts" style="display:block;border:0;width:150px;height:auto"></a></td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e6e3df;border-radius:14px;padding:28px 26px 14px">
      <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;font-weight:800;color:#1a1a1a">${esc(o.heading)}</h1>
      ${o.body}
    </td></tr>
    <tr><td style="padding:18px 10px 0;text-align:center;font-size:12px;line-height:1.6;color:#5f6368">${o.footer}<br>ONJJEM, a UK family business · <a href="mailto:${CONTACT}" style="color:#5f6368">${CONTACT}</a></td></tr>
  </table>
</td></tr></table></body></html>`;
}

// ── UK calendar days ─────────────────────────────────────────────────────────
// Dates are handled as whole UK days ("2027-03-07") so clocks and time zones can never move one.
const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const ukToday = (now = new Date()) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => Number(f.find((x) => x.type === t)!.value);
  return ymd(get("year"), get("month"), get("day"));
};
export const ukHour = (now = new Date()) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).find((x) => x.type === "hour")!.value);
const ms = (day: string) => Date.parse(day + "T00:00:00Z");
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 864e5);
export const addDays = (day: string, n: number) => new Date(ms(day) + n * 864e5).toISOString().slice(0, 10);
export const isDay = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(ms(v)) && new Date(ms(v)).toISOString().slice(0, 10) === v;
// "Sunday 7 March" (add the year only when it helps).
export const niceDay = (day: string, withYear = false) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}) }).format(new Date(ms(day))).replace(",", "");

// ── A customer's own 10% code ────────────────────────────────────────────────
// Same terms as the "next order" code: one use, orders of £25 or more. The same
// seed always gives the same code, so a retry can never make two.
export async function personalTenPercent(prefix: string, seed: string, lastDay: string, name = "10% off (reminder)"): Promise<string> {
  const code = prefix + crypto.createHash("sha256").update(seed).digest("hex").slice(0, 6).toUpperCase();
  const stripe = await getUncachableStripeClient();
  const found = await stripe.promotionCodes.list({ code, limit: 1 });
  if (found.data[0]) return code;
  const expires = Math.floor(Date.parse(lastDay + "T23:59:59Z") / 1000);
  const coupon = await stripe.coupons.create({ percent_off: 10, duration: "once", max_redemptions: 1, redeem_by: expires, name });
  const restrictions = { minimum_amount: 2500, minimum_amount_currency: "gbp" };
  try { await stripe.promotionCodes.create({ coupon: coupon.id, code, max_redemptions: 1, expires_at: expires, restrictions } as any); }
  catch { await stripe.promotionCodes.create({ promotion: { type: "coupon", coupon: coupon.id }, code, max_redemptions: 1, expires_at: expires, restrictions } as any); }
  return code;
}

// The visitor's own address, also when the request came through Cloudflare.
export const clientIp = (req: { headers: Record<string, unknown>; ip?: string }) =>
  String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() || req.ip || "unknown";

// Small per-day limiter kept in memory: true once somebody goes over.
export function dailyLimit(max: number) {
  const hits = new Map<string, { day: string; n: number }>();
  return (key: string): boolean => {
    const day = new Date().toISOString().slice(0, 10);
    if (hits.size > 5000) for (const [k, v] of hits) if (v.day !== day) hits.delete(k);
    const h = hits.get(key);
    const n = h && h.day === day ? h.n + 1 : 1;
    hits.set(key, { day, n });
    return n > max;
  };
}
