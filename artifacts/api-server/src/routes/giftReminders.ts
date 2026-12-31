// ── Gift reminders (New Year 2027) ────────────────────────────────────────────
// Visitors leave their email and the dates that matter. Two weeks before each
// date they get ONE email with their own 10% code (one use, orders of £25+).
// It comes round again every year until they press stop, which deletes
// everything we hold. They are NOT added to the general offers list: this is
// the only thing they asked for.
import { Router } from "express";
import type { Request, Response } from "express";
import crypto from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { sendRawEmail, sendAdminText } from "../email/mailer";
import { SITE, CONTACT, esc, p, button, codeBox, lightEmail, ukToday, ukHour, ymd, addDays, daysBetween, niceDay, personalTenPercent, clientIp, dailyLimit } from "../email/light";
import { logger } from "../lib/logger";

const router = Router();
const DAYS_BEFORE = 14;
const MAX_DATES = 12; // per email address
const FIXED: Record<string, string> = { valentines: "Valentine's Day", mothers: "Mother's Day", fathers: "Father's Day" };

type Row = { id: number; token: string; email: string; kind: string; label: string; day: number; month: number; sent_for: string | null; fails: number };
type Item = { kind: string; label: string; day: number; month: number };

let ready = false;
async function ensureTable(): Promise<void> {
  if (ready) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS gift_reminders (
      id         SERIAL PRIMARY KEY,
      token      TEXT NOT NULL,
      email      TEXT NOT NULL,
      kind       TEXT NOT NULL,
      label      TEXT NOT NULL,
      day        INTEGER NOT NULL DEFAULT 0,
      month      INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      sent_for   TEXT,
      fails      INTEGER NOT NULL DEFAULT 0,
      UNIQUE (email, kind, label, day, month)
    )`);
  ready = true;
}

// ── Working out the next date ────────────────────────────────────────────────
function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return ymd(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}
function dateIn(year: number, it: Item): string {
  if (it.kind === "valentines") return ymd(year, 2, 14);
  if (it.kind === "mothers") return addDays(easter(year), -21); // UK Mothering Sunday: three weeks before Easter
  if (it.kind === "fathers") { // third Sunday in June
    const first = new Date(Date.UTC(year, 5, 1)).getUTCDay();
    return ymd(year, 6, 1 + ((7 - first) % 7) + 14);
  }
  const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  return it.month === 2 && it.day === 29 && !leap ? ymd(year, 2, 28) : ymd(year, it.month, it.day);
}
export function nextDate(it: Item, today: string): string {
  const y = Number(today.slice(0, 4));
  const d = dateIn(y, it);
  return d >= today ? d : dateIn(y + 1, it);
}

// Names can use letters, numbers and simple punctuation only. No dots, slashes or @,
// so nobody can use this form to send links to other people.
const NAME_OK = /^[\p{L}\p{M}0-9 '’&,!-]{2,40}$/u;
function cleanItem(v: unknown): Item | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const kind = String(o.kind ?? "");
  if (Object.hasOwn(FIXED, kind)) return { kind, label: FIXED[kind], day: 0, month: 0 };
  if (kind !== "date") return null;
  const label = String(o.label ?? "").replace(/\s+/g, " ").trim();
  const day = Number(o.day), month = Number(o.month);
  if (!NAME_OK.test(label) || !Number.isInteger(day) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  if (day < 1 || day > new Date(Date.UTC(2028, month, 0)).getUTCDate()) return null; // 2028 is a leap year, so 29 Feb is allowed
  return { kind, label, day, month };
}

const stopUrl = (token: string) => `${SITE}/api/gift-reminders/stop?t=${token}`;
const stopHeaders = (token: string) => ({ "List-Unsubscribe": `<${stopUrl(token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
const footer = (token: string) =>
  `You're getting this because you asked for gift reminders on onjjem.com. <a href="${stopUrl(token)}" style="color:#5f6368">Stop my reminders</a>`;

// ── Sign up ──────────────────────────────────────────────────────────────────
const tooManySignups = dailyLimit(8);
const tooManyConfirmations = dailyLimit(3);

router.post("/gift-reminders", async (req: Request, res: Response) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  if (typeof b.website === "string" && b.website) { res.json({ ok: true, items: [] }); return; } // robots fill in every box
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) { res.status(400).json({ error: "Please check your email address." }); return; }
  const raw = Array.isArray(b.items) ? b.items.slice(0, 8) : [];
  if (!raw.length) { res.status(400).json({ error: "Pick a day, or add a date, first." }); return; }
  const items = raw.map(cleanItem);
  if (items.some((x) => !x)) { res.status(400).json({ error: "Please give each date a name, a day and a month. Names can use letters and numbers." }); return; }
  if (tooManySignups(clientIp(req as any))) { res.status(429).json({ error: "That's a lot of sign-ups from one place today. Please try again tomorrow." }); return; }

  try {
    await ensureTable();
    const had = (await db.execute(sql`SELECT token FROM gift_reminders WHERE email = ${email}`)).rows as { token: string }[];
    const token = had[0]?.token ?? crypto.randomBytes(18).toString("base64url");
    const added: Item[] = [];
    for (const it of items as Item[]) {
      if (had.length + added.length >= MAX_DATES) break;
      const ins = await db.execute(sql`
        INSERT INTO gift_reminders (token, email, kind, label, day, month)
        VALUES (${token}, ${email}, ${it.kind}, ${it.label}, ${it.day}, ${it.month})
        ON CONFLICT DO NOTHING RETURNING id`);
      if (ins.rows.length) added.push(it);
    }
    const today = ukToday();
    const view = (list: Item[]) => list.map((it) => {
      const date = nextDate(it, today);
      const remind = addDays(date, -DAYS_BEFORE);
      return { label: it.label, date: niceDay(date), remind: remind <= today ? "in the next day" : "on " + niceDay(remind), sort: date };
    }).sort((x, y) => (x.sort < y.sort ? -1 : 1)).map(({ sort: _s, ...v }) => v);

    if (added.length) {
      const list = view(added);
      if (!tooManyConfirmations(email)) {
        const rows = list.map((v) => `<tr><td style="padding:12px 0;border-top:1px solid #eeebe7;font-size:16px;color:#1a1a1a"><b>${esc(v.label)}</b><br><span style="font-size:14px;color:#5f6368">${esc(v.date)}. We'll email you ${esc(v.remind)}.</span></td></tr>`).join("");
        sendRawEmail(email, list.length === 1 ? `Reminder set: ${list[0].label} 🎁` : `${list.length} gift reminders set 🎁`, lightEmail({
          preheader: "We'll be in touch two weeks before, with 10% off.",
          heading: "You're all set",
          body: p("Two weeks before each date we'll send you one email with your own 10% off code. That's all we'll send.") +
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${rows}</table>`,
          footer: `Didn't ask for this? <a href="${stopUrl(token)}" style="color:#5f6368">Remove me</a> and we'll delete your details.`,
        }), { headers: stopHeaders(token) }).catch((err) => logger.warn({ err }, "gift reminder confirmation failed"));
      }
      const people = Number(((await db.execute(sql`SELECT COUNT(DISTINCT email)::int AS n FROM gift_reminders`)).rows[0] as { n: number }).n);
      sendAdminText(`🎁 New gift reminder sign-up (${people} people so far)`, `${email}\n\n${list.map((v) => `${v.label}: ${v.date}`).join("\n")}`).catch(() => {});
      logger.info({ dates: added.length, people }, "Gift reminder sign-up");
    }
    res.json({ ok: true, already: !added.length, items: view(items as Item[]) });
  } catch (err) {
    logger.error({ err }, "gift reminder sign-up failed");
    res.status(500).json({ error: "Sorry, that didn't save. Please try again." });
  }
});

// ── Stop: deletes every date we hold for that person ─────────────────────────
// Opening the link only shows a button, because some email apps open links by themselves to check them.
const page = (title: string, text: string, form = "") => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | ONJJEM</title>
<body style="margin:0;font:17px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1a1a1a;text-align:center;padding:48px 20px"><h1 style="font-size:26px;margin:0 0 10px">${title}</h1><p style="max-width:440px;margin:0 auto 22px;color:#3c4043">${text}</p>${form}<p><a href="${SITE}" style="color:#d6304a">Back to onjjem.com</a></p></body></html>`;

router.get("/gift-reminders/stop", (req: Request, res: Response) => {
  const t = String(req.query.t ?? "");
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(t)) { res.status(400).type("html").send(page("That link isn't complete", `Email <a href="mailto:${CONTACT}">${CONTACT}</a> and we'll remove you.`)); return; }
  res.type("html").send(page("Stop your gift reminders?", "We'll delete your email address and all your dates.",
    `<form method="post" action="/api/gift-reminders/stop?t=${t}"><button style="font:700 17px/1 inherit;font-family:inherit;background:#d6304a;color:#fff;border:0;border-radius:8px;padding:16px 28px;margin:0 0 22px;cursor:pointer">Yes, stop and delete</button></form>`));
});
router.post("/gift-reminders/stop", async (req: Request, res: Response) => {
  try {
    await ensureTable();
    await db.execute(sql`DELETE FROM gift_reminders WHERE token = ${String(req.query.t ?? "")}`);
    res.type("html").send(page("All done", "Your reminders have stopped and your details are deleted."));
  } catch (err) {
    logger.error({ err }, "gift reminder stop failed");
    res.status(500).type("html").send(page("That didn't work", `Email <a href="mailto:${CONTACT}">${CONTACT}</a> and we'll remove you.`));
  }
});

// ── The reminder itself ──────────────────────────────────────────────────────
export function reminderEmail(r: { label: string; token: string }, date: string, left: number, code: string, codeEnds: string) {
  const when = left === 1 ? "tomorrow" : left === 14 ? "in two weeks" : left === 7 ? "in a week" : `in ${left} days`;
  const html = lightEmail({
    preheader: "Your own 10% off code is inside.",
    heading: `${r.label} is ${when}`,
    body: p(`You asked us to remind you. The date is <b>${esc(niceDay(date))}</b>.`) +
      p("Pick a favourite photo, see it on the gift before you pay, or turn it into a cartoon first.") +
      codeBox(code, `Enter it at checkout. One use, on orders of £25 or more, until ${esc(niceDay(codeEnds))}.`) +
      button(`${SITE}/?utm_source=reminder&utm_medium=email&utm_campaign=gift_reminder`, "Choose a gift") +
      p(left >= 10
        ? `Most orders arrive within a week. Cutting it fine? <a href="${SITE}/gift-cards" style="color:#d6304a">Gift e-cards</a> arrive by email in minutes.`
        : `Most orders take up to a week to arrive. For something sooner, <a href="${SITE}/gift-cards" style="color:#d6304a">gift e-cards</a> arrive by email in minutes.`),
    footer: footer(r.token),
  });
  return { subject: `${r.label} is ${when} 🎁 (10% off inside)`, html };
}

// Runs every hour, sends between 8am and 8pm UK.
export async function runGiftReminders(now = new Date(), gap = 600): Promise<{ sent: number; failed: number }> {
  const out = { sent: 0, failed: 0 };
  const hour = ukHour(now);
  if (hour < 8 || hour >= 20) return out;
  await ensureTable();
  const today = ukToday(now);
  const rows = (await db.execute(sql`SELECT * FROM gift_reminders WHERE fails < 5 ORDER BY id`)).rows as unknown as Row[];
  for (const r of rows) {
    const date = nextDate(r, today);
    const left = daysBetween(today, date);
    if (left < 1 || left > DAYS_BEFORE || r.sent_for === date) continue;
    // Claim it first, so it can never be sent twice.
    const claim = await db.execute(sql`UPDATE gift_reminders SET sent_for = ${date} WHERE id = ${r.id} AND sent_for IS DISTINCT FROM ${date} RETURNING id`);
    if (!claim.rows.length) continue;
    try {
      const ends = left < DAYS_BEFORE ? addDays(today, DAYS_BEFORE) : date;
      const code = await personalTenPercent("GIFT10", `gift-reminder:${r.token}:${r.id}:${date}`, ends);
      const m = reminderEmail(r, date, left, code, ends);
      await sendRawEmail(r.email, m.subject, m.html, { headers: stopHeaders(r.token) });
      await db.execute(sql`UPDATE gift_reminders SET fails = 0 WHERE id = ${r.id}`);
      out.sent++;
    } catch (err) {
      out.failed++;
      await db.execute(sql`UPDATE gift_reminders SET sent_for = ${r.sent_for}, fails = fails + 1 WHERE id = ${r.id}`);
      logger.warn({ err: err instanceof Error ? err.message : String(err), id: r.id }, "gift reminder not sent");
      if (r.fails + 1 >= 5) sendAdminText("⚠️ A gift reminder couldn't be sent", `Tried 5 times.\n${r.email}\n${r.label}: ${niceDay(date)}`).catch(() => {});
    }
    if (gap) await new Promise((ok) => setTimeout(ok, gap)); // Resend allows two emails a second
  }
  if (out.sent || out.failed) logger.info(out, "Gift reminders run");
  return out;
}

export default router;
