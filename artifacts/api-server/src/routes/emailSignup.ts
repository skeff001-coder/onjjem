// Offers by email: the sign-up box at the bottom of every UK page.
// Each person gets their own one-use 10% code, and only by email, so it always goes to a real address.
import { Router } from "express";
import type { Request, Response } from "express";
import crypto from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { sendRawEmail, sendAdminText } from "../email/mailer";
import { SITE, CONTACT, addDays, button, clientIp, codeBox, dailyLimit, esc, lightEmail, niceDay, p, personalTenPercent, ukToday } from "../email/light";
import { logger } from "../lib/logger";

const router = Router();
const CODE_DAYS = 90;

let ready: Promise<void> | null = null;
function ensureSubscribersTable(): Promise<void> {
  ready ??= (async () => {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS email_subscribers (email TEXT PRIMARY KEY, subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await db.execute(sql`ALTER TABLE email_subscribers ADD COLUMN IF NOT EXISTS token TEXT`);
    await db.execute(sql`ALTER TABLE email_subscribers ADD COLUMN IF NOT EXISTS page TEXT`);
  })().catch((err) => { ready = null; throw err; });
  return ready;
}

const stopUrl = (token: string) => `${SITE}/api/offers/stop?t=${token}`;

export function offersEmail(token: string, code: string, ends: string) {
  return {
    subject: "Your 10% off is here 🎁",
    html: lightEmail({
      preheader: "Your own code, for your first ONJJEM gift.",
      heading: "Thank you for joining us",
      body: p("Here's 10% off your first gift. It's your own code, so please keep it to yourself.") +
        codeBox(code, `Enter it at checkout. One use, on an order of £25 or more, until ${esc(niceDay(ends, true))}.`) +
        button(`${SITE}/?utm_source=offers&utm_medium=email&utm_campaign=welcome`, "Choose a gift") +
        p("We'll write when there's an offer or a new gift worth telling you about, and not otherwise."),
      footer: `You're getting this because you signed up for offers on onjjem.com. <a href="${stopUrl(token)}" style="color:#5f6368">Unsubscribe</a>`,
    }),
    headers: { "List-Unsubscribe": `<${stopUrl(token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

const tooManySignups = dailyLimit(8);
const tooManyEmails = dailyLimit(2);

router.post("/email-signup", async (req: Request, res: Response) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  if (typeof b.website === "string" && b.website) { res.json({ ok: true }); return; } // robots fill in every box
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) { res.status(400).json({ error: "Please check your email address." }); return; }
  if (tooManySignups(clientIp(req as any))) { res.status(429).json({ error: "That's a lot of sign-ups from one place today. Please try again tomorrow." }); return; }

  try {
    await ensureSubscribersTable();
    const page = String(b.page ?? "").replace(/[^\w/.-]/g, "").slice(0, 80);
    const row = (await db.execute(sql`
      INSERT INTO email_subscribers (email, token, page) VALUES (${email}, ${crypto.randomBytes(18).toString("base64url")}, ${page})
      ON CONFLICT (email) DO UPDATE SET token = COALESCE(email_subscribers.token, EXCLUDED.token)
      RETURNING token, (xmax = 0) AS fresh`)).rows[0] as { token: string; fresh: boolean };

    // The answer is the same whether or not they were already on the list, so nobody can use this to look people up.
    if (!tooManyEmails(email)) {
      const ends = addDays(ukToday(), CODE_DAYS);
      const code = await personalTenPercent("HELLO", "offers:" + email, ends, "10% off (offers by email)");
      const mail = offersEmail(row.token, code, ends);
      await sendRawEmail(email, mail.subject, mail.html, { headers: mail.headers });
    }
    if (row.fresh) {
      const people = Number(((await db.execute(sql`SELECT COUNT(*)::int AS n FROM email_subscribers`)).rows[0] as { n: number }).n);
      sendAdminText(`💌 New sign-up for offers (${people} people so far)`, `${email}${page ? `\nFrom ${page}` : ""}`).catch(() => {});
      logger.info({ people }, "Offers sign-up");
    }
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "offers sign-up failed");
    res.status(500).json({ error: "Sorry, that didn't work. Please try again in a moment." });
  }
});

// ── Unsubscribe ──────────────────────────────────────────────────────────────
// Opening the link only shows a button, because some email apps open links by themselves to check them.
const stopPage = (title: string, text: string, form = "") => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | ONJJEM</title>
<body style="margin:0;background:#fcfbf8;font:17px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1c1a18;text-align:center;padding:48px 20px"><h1 style="font:500 28px/1.25 Georgia,serif;margin:0 0 10px">${title}</h1><p style="max-width:440px;margin:0 auto 22px;color:#57504a">${text}</p>${form}<p><a href="${SITE}" style="color:#b8263d">onjjem.com</a></p></body></html>`;
const badLink = stopPage("That link isn't complete", `Email <a href="mailto:${CONTACT}" style="color:#b8263d">${CONTACT}</a> and we'll take you off the list.`);

router.get("/offers/stop", (req: Request, res: Response) => {
  const t = String(req.query.t ?? "");
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(t)) { res.status(400).type("html").send(badLink); return; }
  res.type("html").send(stopPage("Stop our offers?", "We'll take your email address off the list and won't write again.",
    `<form method="post" action="/api/offers/stop?t=${t}"><button style="font:600 17px/1 inherit;font-family:inherit;background:#1c1a18;color:#fff;border:0;border-radius:999px;padding:17px 30px;margin:0 0 22px;cursor:pointer">Yes, unsubscribe me</button></form>`));
});
router.post("/offers/stop", async (req: Request, res: Response) => {
  const t = String(req.query.t ?? "");
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(t)) { res.status(400).type("html").send(badLink); return; }
  try {
    await ensureSubscribersTable();
    const gone = (await db.execute(sql`DELETE FROM email_subscribers WHERE token = ${t} RETURNING email`)).rows as { email: string }[];
    // Also stop the older giveaway offers for the same person. (That table may not exist everywhere.)
    if (gone[0]) await db.execute(sql`UPDATE giveaway_entries SET marketing = FALSE WHERE LOWER(email) = ${gone[0].email}`).catch(() => {});
    res.type("html").send(stopPage("You're unsubscribed", "We've taken you off the list. Any code we sent you still works."));
  } catch (err) {
    logger.error({ err }, "offers unsubscribe failed");
    res.status(500).type("html").send(stopPage("That didn't work", `Email <a href="mailto:${CONTACT}" style="color:#b8263d">${CONTACT}</a> and we'll take you off the list.`));
  }
});

export default router;
