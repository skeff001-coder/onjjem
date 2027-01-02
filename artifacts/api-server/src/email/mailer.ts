/**
 * ONJJEM transactional email module.
 *
 * Required Railway variable:
 *   RESEND_API_KEY — API key from resend.com
 *
 * Optional:
 *   EMAIL_FROM    — the address emails are sent from, e.g. orders@onjjem.com
 *                    (must be on a domain verified with Resend, or use
 *                    onboarding@resend.dev for testing before verifying)
 *   EMAIL_ADMIN   — where admin order notifications are sent (your inbox)
 *
 * If RESEND_API_KEY is not set, emails are skipped and a warning is logged.
 * Nothing breaks — orders still process and get queued for Prodigi.
 */

import { Resend } from "resend";
import { GIFT_VERSES, type GiftNote } from "../giftVerses";
import { logger } from "../lib/logger";

function getResend(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

const FROM = () => `ONJJEM <${process.env.EMAIL_FROM ?? "onboarding@resend.dev"}>`;
const ADMIN = () => process.env.EMAIL_ADMIN ?? "";

// ── Shared design tokens ──────────────────────────────────────────────────────
const GOLD = "#C9960C";
const BG = "#12100B";
const SURFACE = "#1C1A14";
const TEXT = "#E8E2D6";
const MUTED = "rgba(232,226,214,0.55)";

function baseTemplate(preheader: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>ONJJEM</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
  body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
  body{margin:0;padding:0;background:${BG};font-family:Georgia,"Times New Roman",serif;color:${TEXT}}
  a{color:${GOLD};text-decoration:none}
  a:hover{text-decoration:underline}
  .preheader{display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:${BG};mso-hide:all}
  @media only screen and (max-width:600px){
    .wrapper{width:100%!important;padding:0!important}
    .card{border-radius:0!important}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${BG}">
<span class="preheader">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:40px 16px">
  <tr><td align="center">
    <table class="wrapper" role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">

      <!-- Header -->
      <tr><td align="center" style="padding-bottom:28px">
        <table role="presentation" cellpadding="0" cellspacing="0">
          <tr>
            <td style="border-bottom:2px solid ${GOLD};padding-bottom:10px;text-align:center">
              <span style="font-size:11px;letter-spacing:.22em;color:${GOLD};opacity:.7;text-transform:uppercase;display:block;margin-bottom:6px"> UK family business · Est. 2026</span>
              <span style="font-size:28px;font-weight:700;letter-spacing:.12em;color:#FAF7F2;text-transform:uppercase">ONJJEM</span>
            </td>
          </tr>
        </table>
      </td></tr>

      <!-- Card -->
      <tr><td>
        <table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0"
          style="background:${SURFACE};border:1px solid rgba(201,150,12,0.2);border-radius:16px;overflow:hidden">
          ${body}
        </table>
      </td></tr>

      <!-- Footer -->
      <tr><td align="center" style="padding-top:32px">
        <img src="https://onjjem.com/jemzi-64.png" alt="Jemzi" width="48" height="48" style="display:block;margin:0 auto 8px;border-radius:50%">
        <p style="font-size:13px;color:#F3D36B;margin:0 0 4px">Love, Jemzi &amp; the ONJJEM family 💛</p>
        <p style="font-size:11px;color:${MUTED};margin:0 0 6px">
          Share your gift with #JemziSpotted · ONJJEM · UK family business
        </p>
        <p style="font-size:11px;color:${MUTED};margin:0">
          <a href="https://onjjem.com/privacy" style="color:${MUTED}">Privacy Policy</a>
          &nbsp;·&nbsp;
          <a href="https://onjjem.com/support" style="color:${MUTED}">Support</a>
          &nbsp;·&nbsp;
          <a href="mailto:onjjemgifts@gmail.com" style="color:${MUTED}">onjjemgifts@gmail.com</a>
        </p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`;
}

// ── Customer order confirmation ───────────────────────────────────────────────

export interface OrderConfirmationData {
  customerName: string;
  customerEmail: string;
  productName: string;
  amountPaid: number;   // pence
  currency: string;
  shippingAddress: {
    line1: string;
    line2?: string | null;
    city: string;
    postal_code: string;
    country: string;
  };
  stripeSessionId: string;
  bonusCard?: boolean;
  giftCode?: string | null;
}

export async function sendOrderConfirmation(data: OrderConfirmationData): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping customer order confirmation email");
    return;
  }

  const isUSD = (data.currency || "").toLowerCase() === "usd";
  const amount = `${isUSD ? "$" : "£"}${(data.amountPaid / 100).toFixed(2)}`;
  const addrLines = [
    data.shippingAddress.line1,
    data.shippingAddress.line2,
    data.shippingAddress.city,
    data.shippingAddress.postal_code,
    data.shippingAddress.country,
  ].filter(Boolean).join(", ");

  const body = `
    <!-- Gold accent bar -->
    <tr><td style="height:4px;background:linear-gradient(90deg,${GOLD},#F0C040,${GOLD})"></td></tr>

    <!-- Body -->
    <tr><td style="padding:40px 40px 32px">

      <!-- Icon -->
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:24px">
        <tr><td style="width:56px;height:56px;background:rgba(201,150,12,0.12);border:1px solid rgba(201,150,12,0.3);border-radius:50%;text-align:center;vertical-align:middle;font-size:26px">
          🖼
        </td></tr>
      </table>

      <h1 style="font-size:26px;color:#FAF7F2;margin:0 0 8px;font-weight:700">Order Confirmed</h1>
      <p style="font-size:15px;color:${MUTED};margin:0 0 32px;line-height:1.6">
        Thank you, ${data.customerName.split(" ")[0]}. Your photo is being prepared for printing.
      </p>

      <!-- Order summary box -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background:rgba(201,150,12,0.06);border:1px solid rgba(201,150,12,0.18);border-radius:10px;margin-bottom:28px">
        <tr><td style="padding:20px 24px">
          <p style="font-size:10px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">Order Summary</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td style="font-size:15px;color:${TEXT};font-weight:700;padding-bottom:6px">${data.productName}</td>
              <td align="right" style="font-size:15px;color:#FAF7F2;font-weight:700;padding-bottom:6px">${amount}</td>
            </tr>
            ${data.bonusCard ? `<tr>
              <td style="font-size:14px;color:#FAF7F2;padding-top:10px;padding-bottom:6px">🎁 <em>Bonus: Free Playing Cards</em></td>
              <td align="right" style="font-size:14px;color:#27AE60;font-weight:700;padding-top:10px;padding-bottom:6px">FREE</td>
            </tr>` : ""}
            <tr>
              <td colspan="2" style="border-top:1px solid rgba(201,150,12,0.15);padding-top:12px;font-size:12px;color:${MUTED}">
                Ref: ${data.stripeSessionId.slice(-12).toUpperCase()}
              </td>
            </tr>
          </table>
        </td></tr>
      </table>

      ${data.giftCode ? `<!-- Free gift card -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background:linear-gradient(135deg,#7a0016,#c8102e);border:2px solid ${GOLD};border-radius:12px;margin-bottom:28px">
        <tr><td style="padding:22px 24px;text-align:center">
          <p style="font-size:13px;letter-spacing:.14em;color:#ffd66b;text-transform:uppercase;margin:0 0 8px">🎁 A thank-you from us</p>
          <p style="font-size:22px;color:#fff;font-weight:800;margin:0 0 12px">10% off your next order</p>
          <p style="display:inline-block;font-size:24px;letter-spacing:.12em;font-weight:800;color:#1a1a1a;background:#ffd66b;padding:10px 20px;border-radius:8px;margin:0 0 12px">${data.giftCode}</p>
          <p style="font-size:13px;color:#fff;margin:0;line-height:1.6">Enter this code at checkout on ${isUSD ? "onjjem.com/us" : "onjjem.com"} any time until 31 January 2027, even for another Christmas present!<br>One use, on an order of ${isUSD ? "$25" : "£25"} or more.</p>
        </td></tr>
      </table>` : ""}

      <!-- Delivery address -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background:rgba(250,247,242,0.03);border:1px solid rgba(250,247,242,0.08);border-radius:10px;margin-bottom:32px">
        <tr><td style="padding:20px 24px">
          <p style="font-size:10px;letter-spacing:.18em;color:${MUTED};text-transform:uppercase;margin:0 0 8px">Delivering to</p>
          <p style="font-size:14px;color:${TEXT};margin:0;line-height:1.7">${data.customerName}<br>${addrLines}</p>
        </td></tr>
      </table>

      <!-- What happens next -->
      <p style="font-size:10px;letter-spacing:.18em;color:${MUTED};text-transform:uppercase;margin:0 0 14px">What happens next</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px">
        ${[
          ["🎨", isUSD ? "Your photo is sent to our US print studio today" : "Your photo is sent to our UK print studio today"],
          ["📦", isUSD ? "Made to order in 1–3 business days, then shipped free (usually 4–10 business days in total)" : "Made to order in 1–3 working days, then 1–3 days in the post"],
          ["🏠", "Delivered directly to your door"],
        ].map(([icon, text], i) => `
          <tr>
            <td style="width:36px;vertical-align:top;padding-bottom:${i < 2 ? 16 : 0}px">
              <span style="font-size:18px">${icon}</span>
            </td>
            <td style="vertical-align:top;padding-bottom:${i < 2 ? 16 : 0}px;padding-left:12px;font-size:14px;color:${TEXT};line-height:1.5">${text}</td>
          </tr>
        `).join("")}
      </table>

      <!-- CTA -->
      <table role="presentation" cellpadding="0" cellspacing="0">
        <tr><td style="background:${GOLD};border-radius:8px;padding:14px 28px">
          <a href="mailto:onjjemgifts@gmail.com?subject=Order%20${data.stripeSessionId.slice(-12).toUpperCase()}"
            style="color:#12100B;font-size:14px;font-weight:700;letter-spacing:.04em;text-decoration:none">
            Questions? Contact Us
          </a>
        </td></tr>
      </table>

    </td></tr>

    <!-- Bottom accent bar -->
    <tr><td style="height:1px;background:rgba(201,150,12,0.15)"></td></tr>
    <tr><td style="padding:20px 40px;text-align:center">
      <p style="font-size:12px;color:${MUTED};margin:0">
        Printed with care in the United Kingdom 🇬🇧
      </p>
    </td></tr>
  `;

  const { error } = await resend.emails.send({
    from: FROM(),
    to: data.customerEmail,
    subject: `Your ONJJEM order is confirmed ✓`,
    html: baseTemplate(
      `Your ${data.productName} is being made — most orders arrive within a week.`,
      body,
    ),
  });
  if (error) throw new Error(error.message);

  logger.info(
    { to: data.customerEmail, product: data.productName },
    "Customer order confirmation email sent",
  );
}

// ── Admin order notification ──────────────────────────────────────────────────

export interface AdminNotificationData {
  customerName: string;
  customerEmail: string;
  productName: string;
  amountPaid: number;
  currency: string;
  sku: string;
  shippingAddress: {
    line1: string;
    line2?: string | null;
    city: string;
    postal_code: string;
    country: string;
  };
  stripeSessionId: string;
  bolOrderId?: string | null;
  fulfilmentStatus: "auto" | "queued";
  bonusCard?: boolean;
  recipientMessage?: string;
}

export async function sendAdminNotification(data: AdminNotificationData): Promise<void> {
  const resend = getResend();
  const adminEmail = ADMIN();
  if (!resend || !adminEmail) {
    logger.warn("RESEND_API_KEY or EMAIL_ADMIN not set — skipping admin notification email");
    return;
  }

  const isUSD = (data.currency || "").toLowerCase() === "usd";
  const amount = `${isUSD ? "$" : "£"}${(data.amountPaid / 100).toFixed(2)}`;
  const addrLines = [
    data.shippingAddress.line1,
    data.shippingAddress.line2,
    data.shippingAddress.city,
    data.shippingAddress.postal_code,
    data.shippingAddress.country,
  ].filter(Boolean).join("\n");

  const fulfilBadgeColor = data.fulfilmentStatus === "auto"
    ? "rgba(39,174,96,0.15)" : "rgba(201,150,12,0.15)";
  const fulfilTextColor = data.fulfilmentStatus === "auto" ? "#5DE391" : GOLD;
  const fulfilLabel = data.fulfilmentStatus === "auto"
    ? `✅ Sent to Prodigi automatically${data.bolOrderId ? ` · Prodigi #${data.bolOrderId}` : ""}`
    : "⚠️ Not sent to the printer yet: check the order";

  const body = `
    <tr><td style="height:4px;background:linear-gradient(90deg,#27AE60,#5DE391,#27AE60)"></td></tr>
    <tr><td style="padding:36px 40px 32px">

      <p style="font-size:10px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 8px">New Order</p>
      <h1 style="font-size:24px;color:#FAF7F2;margin:0 0 4px;font-weight:700">${amount} received</h1>
      <p style="font-size:14px;color:${MUTED};margin:0 0 28px">${data.productName}${data.bonusCard ? " + FREE Playing Cards" : ""}</p>

      <!-- Fulfilment status -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background:${fulfilBadgeColor};border-radius:8px;margin-bottom:24px">
        <tr><td style="padding:12px 18px;font-size:13px;color:${fulfilTextColor}">${fulfilLabel}</td></tr>
      </table>

      <!-- Details grid -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background:rgba(250,247,242,0.03);border:1px solid rgba(250,247,242,0.08);border-radius:10px;margin-bottom:24px">
        <tr><td style="padding:20px 24px">
          ${[
            ["Customer", `${data.customerName} &lt;${data.customerEmail}&gt;`],
            ["Product", `${data.productName} (${data.sku})`],
            ["Amount", amount],
            ["Stripe Session", data.stripeSessionId],
            ["Ship to", addrLines.replace(/\n/g, "<br>")],
            ...(data.recipientMessage ? [["Gift message", data.recipientMessage]] : []),
          ].map(([label, value]) => `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:14px">
              <tr>
                <td style="width:110px;font-size:11px;letter-spacing:.1em;color:${MUTED};text-transform:uppercase;vertical-align:top;padding-top:2px">${label}</td>
                <td style="font-size:13px;color:${TEXT};line-height:1.6">${value}</td>
              </tr>
            </table>
          `).join("")}
        </td></tr>
      </table>

    </td></tr>
    <tr><td style="height:1px;background:rgba(201,150,12,0.15)"></td></tr>
    <tr><td style="padding:16px 40px;text-align:center">
      <p style="font-size:11px;color:${MUTED};margin:0">ONJJEM Admin · Sent automatically on order completion</p>
    </td></tr>
  `;

  const { error } = await resend.emails.send({
    from: FROM(),
    to: adminEmail,
    subject: `🛍 New ONJJEM order — ${amount} · ${data.productName}`,
    html: baseTemplate(
      `New order: ${data.productName} for ${amount} from ${data.customerName}`,
      body,
    ),
  });
  if (error) throw new Error(error.message);

  logger.info(
    { to: adminEmail, amount, product: data.productName },
    "Admin order notification email sent",
  );
}

// ── Photo fulfilment forward ──────────────────────────────────────────────────

export interface PhotoFulfilmentData {
  refId: string;
  productName: string;
  originalFilename: string;
  contentType: string;
  photoBuffer: Buffer;
}

export async function sendPhotoForFulfilment(data: PhotoFulfilmentData): Promise<void> {
  const resend = getResend();
  const fulfilEmail = process.env.FULFILMENT_EMAIL || ADMIN();
  if (!resend || !fulfilEmail) {
    logger.warn("Email not configured — skipping photo fulfilment forward");
    return;
  }

  const ext = data.originalFilename.split(".").pop() || "jpg";
  const attachmentFilename = `${data.refId}.${ext}`;

  const body = `
    <tr><td style="height:4px;background:linear-gradient(90deg,${GOLD},#F0C040,${GOLD})"></td></tr>
    <tr><td style="padding:36px 40px 32px">

      <p style="font-size:10px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 8px">New Customer Photo</p>
      <h1 style="font-size:24px;color:#FAF7F2;margin:0 0 4px;font-weight:700">Photo for Printing</h1>
      <p style="font-size:14px;color:${MUTED};margin:0 0 28px">A customer has uploaded their photo for the order below. The photo is attached to this email.</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background:rgba(250,247,242,0.03);border:1px solid rgba(250,247,242,0.08);border-radius:10px;margin-bottom:24px">
        <tr><td style="padding:20px 24px">
          ${[
            ["Reference", data.refId],
            ["Product", data.productName],
          ].map(([label, value]) => `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:14px">
              <tr>
                <td style="width:110px;font-size:11px;letter-spacing:.1em;color:${MUTED};text-transform:uppercase;vertical-align:top;padding-top:2px">${label}</td>
                <td style="font-size:13px;color:${TEXT};line-height:1.6;font-weight:700">${value}</td>
              </tr>
            </table>
          `).join("")}
        </td></tr>
      </table>

      <p style="font-size:13px;color:${MUTED};line-height:1.7;margin:0">
        This reference number appears on the <strong style="color:${TEXT}">Prodigi order</strong> for automatic printing and shipping.
      </p>

    </td></tr>
    <tr><td style="height:1px;background:rgba(201,150,12,0.15)"></td></tr>
    <tr><td style="padding:16px 40px;text-align:center">
      <p style="font-size:11px;color:${MUTED};margin:0">ONJJEM · Sent automatically on photo upload</p>
    </td></tr>
  `;

  const { error } = await resend.emails.send({
    from: FROM(),
    to: fulfilEmail,
    subject: `📷 New photo for printing — ${data.refId} · ${data.productName}`,
    html: baseTemplate(
      `Customer photo attached for ${data.productName} — ref ${data.refId}`,
      body,
    ),
    attachments: [
      {
        filename: attachmentFilename,
        content: data.photoBuffer.toString("base64"),
      },
    ],
  });
  if (error) throw new Error(error.message);

  logger.info(
    { to: fulfilEmail, refId: data.refId, product: data.productName },
    "Photo forwarded for fulfilment",
  );
}

// ── Welcome / discount email ───────────────────────────────────────────────────

export async function sendWelcomeEmail(toEmail: string, discountCode: string): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping welcome email");
    return;
  }

  const body = `
    <tr><td style="padding:36px 40px 28px">
      <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">Welcome to ONJJEM</p>
      <h1 style="font-family:Georgia,serif;font-size:28px;font-weight:700;color:#FAF7F2;margin:0 0 18px;line-height:1.25">
        Your 10% discount<br>is waiting for you ✦
      </h1>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 28px">
        Thank you for joining ONJJEM. As a welcome gift, here is your exclusive
        discount code — use it on any order on the website.
      </p>

      <!-- Discount code box -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px">
        <tr>
          <td align="center" style="background:rgba(201,150,12,0.1);border:2px dashed rgba(201,150,12,0.45);border-radius:12px;padding:22px">
            <p style="font-size:11px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 8px">Your discount code</p>
            <p style="font-size:32px;font-weight:700;letter-spacing:.15em;color:#FAF7F2;font-family:Georgia,serif;margin:0">${discountCode}</p>
            <p style="font-size:12px;color:${MUTED};margin:8px 0 0">10% off your first order &nbsp;·&nbsp; No expiry</p>
          </td>
        </tr>
      </table>

      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 28px">
        <tr>
          <td align="center" style="background:linear-gradient(135deg,#8B6200,#C9960C,#F5D78E,#C9960C);border-radius:50px;padding:1px">
            <a href="https://onjjem.com"
              style="display:inline-block;background:#12100B;border-radius:50px;padding:14px 32px;font-family:Georgia,serif;font-size:15px;font-weight:700;color:#F5D78E;text-decoration:none;letter-spacing:.03em">
              ✦ &nbsp;Shop Now
            </a>
          </td>
        </tr>
      </table>

      <p style="font-size:13px;color:${MUTED};line-height:1.7;margin:0">
        Upload any photo and turn it into a beautiful, personalised gift — canvas prints, magic mugs, jigsaws, photo frames and much more, delivered straight to your door.
      </p>
    </td></tr>
    <tr><td style="height:1px;background:rgba(201,150,12,0.15)"></td></tr>
    <tr><td style="padding:16px 40px;text-align:center">
      <p style="font-size:11px;color:${MUTED};margin:0">
        You're receiving this because you subscribed at onjjem.com.
        &nbsp;·&nbsp;
        <a href="mailto:onjjemgifts@gmail.com?subject=Unsubscribe&body=Please%20remove%20me%20from%20your%20list" style="color:${MUTED}">Unsubscribe</a>
      </p>
    </td></tr>
  `;

  const { error } = await resend.emails.send({
    from: FROM(),
    to: toEmail,
    subject: "Your 10% welcome discount — ONJJEM ✦",
    html: baseTemplate(
      "Welcome! Your exclusive 10% discount code is inside.",
      body,
    ),
  });
  if (error) throw new Error(error.message);

  logger.info({ to: toEmail }, "Welcome email sent");
}

// ── Bespoke Cartoon Artwork delivery ───────────────────────────────────────────

export interface CartoonImageData {
  customerName: string;
  customerEmail: string;
  productName: string;
  cartoonBase64: string;
  cartoonMimeType: string;
  extraCartoons?: string[];
}

export async function sendCartoonImage(data: CartoonImageData): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping cartoon image email");
    return;
  }

  // Files arrive as "data:image/...;base64,XXXX". Attachments need the raw base64 only,
  // with the real file type, or the email shows a broken/blank attachment.
  const clean = (v: string) => {
    const m = /^data:image\/([a-z+]+);base64,(.+)$/s.exec(v || "");
    return m ? { ext: m[1] === "jpeg" ? "jpg" : m[1].replace("+xml", ""), b64: m[2] } : { ext: data.cartoonMimeType.includes("png") ? "png" : "jpg", b64: v };
  };
  const files = [data.cartoonBase64, ...(data.extraCartoons ?? [])].map(clean);

  const body = `
    <tr><td style="height:4px;background:linear-gradient(90deg,${GOLD},#F0C040,${GOLD})"></td></tr>
    <tr><td style="padding:40px 40px 32px">

      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:24px">
        <tr><td style="width:56px;height:56px;background:rgba(201,150,12,0.12);border:1px solid rgba(201,150,12,0.3);border-radius:50%;text-align:center;vertical-align:middle;font-size:26px">
          ✨
        </td></tr>
      </table>

      <h1 style="font-size:26px;color:#FAF7F2;margin:0 0 8px;font-weight:700">🎁 Your free gift: your cartoon</h1>
      <p style="font-size:15px;color:${MUTED};margin:0 0 28px;line-height:1.6">
        Hi ${data.customerName.split(" ")[0]}, thank you for your order! As a little thank-you, here's your one-of-a-kind cartoon as a digital file — it's attached to this email to keep. Save it to your phone and use it as a wallpaper or profile picture.
      </p>

      <p style="font-size:13px;color:${MUTED};line-height:1.7;margin:0">
        Your ${data.productName} featuring this artwork is already on its way to our print studio.
      </p>

    </td></tr>
    <tr><td style="height:1px;background:rgba(201,150,12,0.15)"></td></tr>
    <tr><td style="padding:20px 40px;text-align:center">
      <p style="font-size:12px;color:${MUTED};margin:0">
        Printed with care in the United Kingdom 🇬🇧
      </p>
    </td></tr>
  `;

  const { error } = await resend.emails.send({
    from: FROM(),
    to: data.customerEmail,
    subject: `🎁 Your free gift: your cartoon to keep`,
    html: baseTemplate(
      `Your one-of-a-kind cartoon illustration is attached.`,
      body,
    ),
    attachments: files.map((f, i) => ({ filename: `onjjem-cartoon${i ? "-" + (i + 1) : ""}.${f.ext}`, content: f.b64 })),
  });
  if (error) throw new Error(error.message);

  logger.info({ to: data.customerEmail }, "Cartoon image email sent");
}

// ── Digital Gift Card delivery ─────────────────────────────────────────────────

export interface GiftCardEmailData {
  email: string;
  code: string;
  amount: string;
  currency?: "gbp" | "usd";
  bonusCode?: string;
  bonusAmount?: number;
  giftNote?: GiftNote | null; // Jemz Platinum: to/from, recipient email, verse, message
  buyerName?: string;
}

const escHtml = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

// The chosen verse and personal message, styled like a printed card.
function giftNoteHtml(n: GiftNote | null | undefined): string {
  if (!n) return "";
  const v = n.verse ? GIFT_VERSES[n.verse] : undefined;
  if (!v && !n.message && !n.to && !n.from) return "";
  return `<div style="background:#FAF7F2;border-radius:14px;padding:28px 24px;text-align:center;margin:0 0 24px;border:1px solid ${GOLD}">
    ${n.to ? `<p style="font-family:Georgia,serif;font-size:18px;color:#2B2418;margin:0 0 14px">Dear ${escHtml(n.to)},</p>` : ""}
    ${v ? `<p style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${GOLD};margin:0 0 12px">${escHtml(v.title)}</p>
    <p style="font-family:Georgia,serif;font-style:italic;font-size:17px;line-height:1.75;color:#2B2418;margin:0 0 16px">${v.lines.map(escHtml).join("<br>")}</p>` : ""}
    ${n.message ? `<p style="font-family:Georgia,serif;font-size:15px;line-height:1.6;color:#4A3F2E;margin:0 0 12px">${escHtml(n.message)}</p>` : ""}
    ${n.from ? `<p style="font-family:Georgia,serif;font-size:16px;color:#2B2418;margin:10px 0 0">With love, ${escHtml(n.from)}</p>` : ""}
  </div>`;
}

export async function sendGiftCardEmail(data: GiftCardEmailData): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping gift card email");
    return;
  }

  const sym = data.currency === "usd" ? "$" : "£";
  const recipient = data.giftNote?.recipientEmail;
  let forRecipient = false;
  const shop = data.currency === "usd" ? "https://onjjem.com/us/" : "https://onjjem.com";
  const shopLabel = data.currency === "usd" ? "onjjem.com/us" : "onjjem.com";
  const build = () => `
    <tr><td style="height:4px;background:linear-gradient(90deg,${GOLD},#F0C040,${GOLD})"></td></tr>
    <tr><td style="padding:40px 40px 32px">
      <h1 style="font-size:26px;color:#FAF7F2;margin:0 0 8px;font-weight:700">${forRecipient ? `A gift for you${data.giftNote?.to ? ", " + escHtml(data.giftNote.to) : ""}` : "Your Jemz Platinum Gift Card"}</h1>
      <p style="font-size:15px;color:${MUTED};margin:0 0 28px;line-height:1.6">
        ${forRecipient ? `${escHtml(data.giftNote?.from || data.buyerName || "Someone special")} has sent you a Jemz Platinum gift card, to turn your favourite photo into a beautiful gift.` : "Thank you for your purchase! Here's your gift card, ready to give or use."}
      </p>
      ${giftNoteHtml(data.giftNote)}
      <div style="background:${SURFACE};border:1px dashed ${GOLD};border-radius:12px;padding:24px;text-align:center;margin-bottom:24px">
        <p style="font-size:13px;color:${MUTED};margin:0 0 8px;text-transform:uppercase;letter-spacing:1px">Gift Card Value</p>
        <p style="font-size:32px;color:${GOLD};margin:0 0 16px;font-weight:800">${sym}${data.amount}</p>
        <p style="font-size:13px;color:${MUTED};margin:0 0 6px">Redemption Code</p>
        <p style="font-size:22px;color:#FAF7F2;margin:0;font-weight:800;letter-spacing:2px;font-family:monospace">${data.code}</p>
      </div>
      ${data.bonusCode ? `<div style="background:${SURFACE};border:1px dashed #5DE391;border-radius:12px;padding:18px;text-align:center;margin-bottom:24px">
        <p style="font-size:13px;color:#5DE391;margin:0 0 6px;font-weight:700">🖤 Black Friday bonus: ${sym}${data.bonusAmount || 20} extra, free</p>
        <p style="font-size:20px;color:#FAF7F2;margin:0;font-weight:800;letter-spacing:2px;font-family:monospace">${data.bonusCode}</p>
        <p style="font-size:12px;color:${MUTED};margin:8px 0 0">A separate code, for you to keep or pass on. Use it on a different order.</p>
      </div>` : ""}
      <p style="font-size:13px;color:${MUTED};line-height:1.7;margin:0">
        To use this gift card, simply enter the code above in the promo code box at checkout on
        <a href="${shop}" style="color:${GOLD}">${shopLabel}</a> — the value will be deducted
        from your order automatically. This code can be used once, on a single order.
      </p>
    </td></tr>
  `;

  // Sent straight to the person it's for, if the buyer gave their email.
  if (recipient) {
    forRecipient = true;
    const sent = await resend.emails.send({
      from: FROM(),
      to: recipient,
      subject: `🎁 ${data.giftNote?.from || data.buyerName || "Someone special"} sent you a Jemz Platinum gift card`,
      html: baseTemplate(`A ${sym}${data.amount} ONJJEM gift card, just for you.`, build()),
    });
    if (sent.error) throw new Error(sent.error.message);
    forRecipient = false;
  }

  // The buyer always gets their own copy (with the code, in case they want to print it).
  const { error } = await resend.emails.send({
    from: FROM(),
    to: data.email,
    subject: recipient ? `✅ Your gift card has been sent to ${recipient}` : `🎁 Your Jemz Platinum Gift Card (${sym}${data.amount})`,
    html: baseTemplate(
      recipient ? `We've emailed your ${sym}${data.amount} gift card to ${recipient}. Here's your copy.` : `Your ${sym}${data.amount} ONJJEM gift card is ready to use.`,
      (recipient ? `<tr><td style="padding:24px 40px 0"><p style="font-size:15px;color:#FAF7F2;margin:0;line-height:1.6">✅ Sent! We've emailed this gift card to <b>${escHtml(recipient)}</b>. Here's a copy for your records.</p></td></tr>` : "") + build(),
    ),
  });
  if (error) throw new Error(error.message);

  logger.info({ to: data.email, recipient }, "Gift card email sent");
}

// ── Apron loyalty discount delivery ─────────────────────────────────────────

export interface ApronLoyaltyEmailData {
  email: string;
  code: string;
}

export async function sendApronLoyaltyEmail(data: ApronLoyaltyEmailData): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping apron loyalty email");
    return;
  }

  const body = `
    <tr><td style="height:4px;background:linear-gradient(90deg,${GOLD},#F0C040,${GOLD})"></td></tr>
    <tr><td style="padding:40px 40px 32px">
      <h1 style="font-size:26px;color:#FAF7F2;margin:0 0 8px;font-weight:700">Thanks for your apron order! 🧑‍🍳</h1>
      <p style="font-size:15px;color:${MUTED};margin:0 0 28px;line-height:1.6">
        Getting a matching one for someone else? Here's 15% off your next apron, on us.
      </p>
      <div style="background:${SURFACE};border:1px dashed ${GOLD};border-radius:12px;padding:24px;text-align:center;margin-bottom:24px">
        <p style="font-size:13px;color:${MUTED};margin:0 0 8px;text-transform:uppercase;letter-spacing:1px">Your Discount</p>
        <p style="font-size:32px;color:${GOLD};margin:0 0 16px;font-weight:800">15% Off</p>
        <p style="font-size:13px;color:${MUTED};margin:0 0 6px">Redemption Code</p>
        <p style="font-size:22px;color:#FAF7F2;margin:0;font-weight:800;letter-spacing:2px;font-family:monospace">${data.code}</p>
      </div>
      <p style="font-size:13px;color:${MUTED};line-height:1.7;margin:0">
        Simply enter the code above in the promo code box at checkout on
        <a href="https://onjjem.com" style="color:${GOLD}">onjjem.com</a> when you order your next apron —
        perfect for a genuine matching "Mummy &amp; Me" set. This code can be used once, on a single order.
      </p>
    </td></tr>
  `;

  const { error } = await resend.emails.send({
    from: FROM(),
    to: data.email,
    subject: `🧑‍🍳 15% Off Your Next Apron`,
    html: baseTemplate(
      `Here's 15% off your next ONJJEM apron order.`,
      body,
    ),
  });
  if (error) throw new Error(error.message);

  logger.info({ to: data.email }, "Apron loyalty email sent");
}
// ── Tapestry thank-you credit delivery ──────────────────────────────────────

export async function sendTapestryCreditEmail(data: { email: string; code: string; dollars: number }): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping tapestry credit email");
    return;
  }

  const body = `
    <tr><td style="height:4px;background:linear-gradient(90deg,${GOLD},#F0C040,${GOLD})"></td></tr>
    <tr><td style="padding:40px 40px 32px">
      <h1 style="font-size:26px;color:#FAF7F2;margin:0 0 8px;font-weight:700">Thank you for your tapestry order! 🏔️</h1>
      <p style="font-size:15px;color:${MUTED};margin:0 0 28px;line-height:1.6">
        Here's a free $${data.dollars} gift card to spend on anything else at ONJJEM, as a thank you.
      </p>
      <div style="background:${SURFACE};border:1px dashed ${GOLD};border-radius:12px;padding:24px;text-align:center;margin-bottom:24px">
        <p style="font-size:13px;color:${MUTED};margin:0 0 8px;text-transform:uppercase;letter-spacing:1px">Your Gift Card</p>
        <p style="font-size:32px;color:${GOLD};margin:0 0 16px;font-weight:800">$${data.dollars} Off</p>
        <p style="font-size:13px;color:${MUTED};margin:0 0 6px">Redemption Code</p>
        <p style="font-size:22px;color:#FAF7F2;margin:0;font-weight:800;letter-spacing:2px;font-family:monospace">${data.code}</p>
      </div>
      <p style="font-size:13px;color:${MUTED};line-height:1.7;margin:0">
        Enter the code in the promo code box at checkout on
        <a href="https://onjjem.com/us/" style="color:${GOLD}">onjjem.com</a>. It works once, on any order of $25 or more, and is valid for 6 months.
      </p>
    </td></tr>
  `;

  const { error } = await resend.emails.send({
    from: FROM(),
    to: data.email,
    subject: `🎁 Your free $${data.dollars} ONJJEM gift card`,
    html: baseTemplate(`Your free $${data.dollars} gift card, a thank-you for your tapestry order.`, body),
  });
  if (error) throw new Error(error.message);

  logger.info({ to: data.email }, "Tapestry credit email sent");
}

// ── "Finish your order" email (abandoned checkout) ───────────────────────────
// Sent once, about 2 hours after someone leaves the Stripe payment page.
export async function sendCartRecovery(data: {
  customerEmail: string;
  customerName?: string;
  recoveryUrl: string;
  isUSD: boolean;
}): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping cart recovery email");
    return;
  }
  const hi = data.customerName ? `Hi ${data.customerName.split(" ")[0]},` : "Hi there,";
  const shipping = data.isUSD ? "made to order in the USA and shipped free" : "made to order in the UK with free delivery";
  const body = `
      <p style="font-size:22px;color:${GOLD};margin:0 0 16px;font-weight:700">Your gift is still waiting 🎁</p>
      <p style="font-size:15px;line-height:1.7;margin:0 0 16px">${hi}</p>
      <p style="font-size:15px;line-height:1.7;margin:0 0 16px">You started an order with ONJJEM but didn't quite finish. We've saved your photo and your choices, so you can pick up right where you left off. It's ${shipping}.</p>
      <p style="margin:28px 0;text-align:center">
        <a href="${data.recoveryUrl}" style="display:inline-block;background:${GOLD};color:#12100B;font-weight:700;padding:14px 28px;border-radius:8px;font-family:Arial,sans-serif">Finish my order →</a>
      </p>
      <p style="font-size:13px;line-height:1.6;color:${MUTED};margin:0">Any questions? Just reply to this email. This is the only reminder we'll send about this order.</p>`;
  const { error } = await resend.emails.send({
    from: FROM(),
    to: data.customerEmail,
    subject: "Your ONJJEM gift is still waiting 🎁",
    html: baseTemplate("We saved your photo. Finish your order in one tap.", body),
  });
  if (error) logger.error({ error }, "Cart recovery email failed");
  else logger.info({ to: data.customerEmail }, "Cart recovery email sent");
}

// ── Giveaway (Oct 2026): entry confirmation + admin notice ───────────────────

export async function sendGiveawayConfirmation(data: { email: string; name: string; petName: string; marketing: boolean; country: string }): Promise<void> {
  const resend = getResend();
  if (!resend) { logger.warn("RESEND_API_KEY not set — skipping giveaway confirmation"); return; }
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const noName = !data.petName || data.petName.toLowerCase() === "you";
  const who = noName ? "your photo" : esc(data.petName);
  const cartoonUrl = data.country === "US" ? "https://onjjem.com/cartoon?region=us" : "https://onjjem.com/cartoon";
  const promo = data.marketing ? `
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 10px">Can't wait to see if you've won? Use <b style="color:#F5D78E">WELCOME10</b> for 10% off any order.</p>` : "";
  const body = `
    <tr><td style="padding:36px 40px 28px">
      <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">Giveaway entry confirmed 🎁</p>
      <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#FAF7F2;margin:0 0 18px;line-height:1.25">You're in, ${esc(data.name)}! Good luck 🍀</h1>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 18px">The winner is picked at random after <b>8pm UK time (3pm ET) on Sunday 1 November 2026</b>, and we'll email them by Monday 2 November. The prize is a £40 ONJJEM gift card ($50 in the US) plus the photo you entered printed as a postcard, posted free.</p>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 22px">While you wait, see ${who} as a cartoon right now. It's free and takes seconds.</p>
      ${data.country === "US" ? "" : `<p style="font-size:15px;color:${TEXT};line-height:1.7;margin:-10px 0 22px">🎁 As a thank you for entering, your cartoon is <b>FREE</b> on any gift until 30 November (normally £1.99). Just order from the same phone or computer you entered on.</p>`}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 24px"><tr><td align="center" style="background:linear-gradient(135deg,#8B6200,#C9960C,#F5D78E,#C9960C);border-radius:50px;padding:1px">
        <a href="${cartoonUrl}" style="display:inline-block;background:#12100B;border-radius:50px;padding:14px 32px;font-family:Georgia,serif;font-size:15px;font-weight:700;color:#F5D78E;text-decoration:none">✦ &nbsp;See my photo as a cartoon</a>
      </td></tr></table>${promo}
      <p style="font-size:12px;color:${MUTED};line-height:1.6;margin:14px 0 0">We'll never ask for payment or card details to claim a prize. Full terms: <a href="https://onjjem.com/giveaway">onjjem.com/giveaway</a></p>
    </td></tr>`;
  const { error } = await resend.emails.send({
    from: FROM(), to: data.email,
    subject: noName ? `You're entered in the ONJJEM giveaway! Good luck 🎁` : `You're entered! Good luck to ${data.petName} 🎁`,
    html: baseTemplate("Your ONJJEM giveaway entry is confirmed.", body),
  });
  if (error) throw new Error(error.message);
}

export async function sendGiveawayAdminEntry(data: { email: string; name: string; petName: string; country: string; marketing: boolean; total: number; photo?: string | null }): Promise<void> {
  const resend = getResend(); const adminEmail = ADMIN();
  if (!resend || !adminEmail) return;
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const body = `<tr><td style="padding:28px 32px">
    <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 10px">New giveaway entry · #${data.total}</p>
    <p style="font-size:15px;color:${TEXT};line-height:1.8;margin:0">${esc(data.name)} (${esc(data.email)})<br>Pet: ${esc(data.petName)}<br>Country: ${esc(data.country)}<br>Marketing emails OK: ${data.marketing ? "yes" : "no"}<br>Pet photo: ${data.photo ? "attached 📎" : "none"}</p>
  </td></tr>`;
  const pm = data.photo ? /^data:image\/([a-z]+);base64,(.*)$/.exec(data.photo) : null;
  await resend.emails.send({ from: FROM(), to: adminEmail, subject: `🎁 Giveaway entry #${data.total}: ${data.petName}`, html: baseTemplate("New giveaway entry", body),
    attachments: pm ? [{ filename: `${data.petName.replace(/[^a-z0-9]+/gi, "-") || "pet"}.${pm[1] === "jpeg" ? "jpg" : pm[1]}`, content: pm[2] }] : undefined });
}

// Giveaway follow-up offer to entrants who ticked "send me offers".
export function giveawayPromoEmail(data: { name: string; country: string; claimUrl: string; unsubUrl: string }): { subject: string; html: string } {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const us = data.country === "US";
  const name = esc(((data.name || "").trim().split(/\s+/)[0] || "there").toLowerCase().replace(/(^|[-'])\p{L}/gu, (c) => c.toUpperCase()));
  const btn = (label: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px auto 24px"><tr><td align="center" style="background:linear-gradient(135deg,#8B6200,#C9960C,#F5D78E,#C9960C);border-radius:50px;padding:2px">
        <a href="${data.claimUrl}" style="display:inline-block;background:#12100B;border-radius:50px;padding:14px 34px;font-family:Georgia,serif;font-size:16px;font-weight:700;color:#F5D78E;text-decoration:none">${label}</a></td></tr></table>`;
  const perks = us
    ? `<p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 10px">🎨 Your photo turned into a <b>cartoon, free</b> on every gift.</p>
       <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 20px">💸 <b style="color:#F5D78E">10% off</b> your first order with code <b style="color:#F5D78E">WELCOME10</b>.</p>`
    : `<p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 10px">🎨 As a thank you for entering, your <b>cartoon is FREE</b> on any gift until 30 November (normally £1.99).</p>
       <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 20px">💸 Plus <b style="color:#F5D78E">10% off</b> your first order with code <b style="color:#F5D78E">WELCOME10</b>.</p>`;
  const body = `
    <tr><td style="padding:36px 40px 28px">
      <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">Thanks for entering 🎁</p>
      <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#FAF7F2;margin:0 0 18px;line-height:1.25">Hi ${name}, your free cartoon is waiting</h1>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 18px">You're in the draw for the ${us ? "$50" : "£40"} gift card (we pick the winner on Sunday 1 November). While you wait, here's a little something for being one of our first entrants:</p>
      ${perks}
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 6px">Mugs, blankets, cushions, prints, calendars and more, with your own photo, printed and posted to your door.${us ? "" : " Order by 9 December for Christmas."}</p>
      ${btn("Make my gift ✨")}
      <p style="font-size:12px;color:${MUTED};line-height:1.6;margin:14px 0 0">You're getting this because you ticked "send me offers" when you entered our giveaway. <a href="${data.unsubUrl}" style="color:${MUTED}">Unsubscribe</a> with one click. ONJJEM, a UK family business.</p>
    </td></tr>`;
  return { subject: us ? "Your free cartoon + 10% off 🎁" : "Your free cartoon is waiting 🎁 (+10% off)", html: baseTemplate("A thank-you for entering the ONJJEM giveaway.", body) };
}

export async function sendRawEmail(
  to: string, subject: string, html: string,
  extra: { headers?: Record<string, string>; attachments?: { filename: string; content: string }[] } = {},
): Promise<void> {
  const resend = getResend();
  if (!resend) throw new Error("RESEND_API_KEY not set");
  const { error } = await resend.emails.send({ from: FROM(), to, subject, html, replyTo: "onjjemgifts@gmail.com", ...extra });
  if (error) throw new Error(error.message);
}

// Free cartoon for giveaway entrants who uploaded a photo (the thank-you gift promised on the form).
export function giveawayCartoonEmail(data: { name: string; country: string; imgUrl: string; claimUrl: string }): { subject: string; html: string } {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const us = data.country === "US";
  const name = esc(((data.name || "").trim().split(/\s+/)[0] || "there").toLowerCase().replace(/(^|[-'])\p{L}/gu, (c) => c.toUpperCase()));
  const body = `
    <tr><td style="padding:36px 40px 28px">
      <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">Your free cartoon 🎨</p>
      <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#FAF7F2;margin:0 0 16px;line-height:1.25">Hi ${name}, here's your photo as a cartoon!</h1>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 18px">Thanks for entering our giveaway. As promised, we turned the photo you sent into a cartoon. It's attached too, so you can save it.</p>
      <p style="margin:0 0 22px;text-align:center"><img src="${data.imgUrl}" alt="Your cartoon" width="420" style="max-width:100%;height:auto;border-radius:14px;border:1px solid rgba(201,150,12,.35)"></p>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 6px">Want it on a mug, cushion or blanket? ${us ? "Cartoons are always free in our US shop." : "Your cartoon is <b>free on any gift until 30 November</b> (normally £1.99)."} Just upload the same photo and choose the cartoon.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px auto 22px"><tr><td align="center" style="background:linear-gradient(135deg,#8B6200,#C9960C,#F5D78E,#C9960C);border-radius:50px;padding:2px">
        <a href="${data.claimUrl}" style="display:inline-block;background:#12100B;border-radius:50px;padding:14px 34px;font-family:Georgia,serif;font-size:16px;font-weight:700;color:#F5D78E;text-decoration:none">Put it on a gift ✨</a></td></tr></table>
      <p style="font-size:12px;color:${MUTED};line-height:1.6;margin:14px 0 0">You're getting this one-off email because you uploaded a photo when you entered our giveaway. You're still in the draw (Sun 1 Nov). We'll never ask for card details to claim a prize.</p>
    </td></tr>`;
  return { subject: "🎨 Your photo as a cartoon (free!)", html: baseTemplate("Here's the cartoon of the photo you sent us.", body) };
}

export async function sendEmailWithAttachment(to: string, subject: string, html: string, filename: string, base64: string): Promise<void> {
  const resend = getResend();
  if (!resend) throw new Error("RESEND_API_KEY not set");
  const { error } = await resend.emails.send({ from: FROM(), to, subject, html, attachments: [{ filename, content: base64 }] });
  if (error) throw new Error(error.message);
}

// Instant digital printable (Halloween colouring page / digital cartoon), sent after payment.
export async function sendPrintableEmail(data: { to: string; name?: string; product: string; downloadUrl: string; contestUrl?: string; xmasBase64?: string | null; filename: string; base64: string; isUS: boolean }): Promise<void> {
  const resend = getResend();
  if (!resend) { logger.warn("RESEND_API_KEY not set: skipping printable email"); return; }
  const hi = data.name ? `Hi ${data.name.split(" ")[0]},` : "Hi there,";
  const coloring = data.product === "coloring";
  const what = coloring ? (data.isUS ? "Halloween coloring page" : "Halloween colouring page") : "Halloween cartoon";
  const body = `
    <tr><td style="padding:36px 40px 28px">
      <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">Your download 🎃</p>
      <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#FAF7F2;margin:0 0 16px;line-height:1.25">Here's your ${what}!</h1>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 16px">${hi} thank you for your order. Your file is attached to this email, and you can download it again any time with the button below.</p>
      ${coloring ? `<p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 16px">🖨️ <b>To print:</b> open the file, tap Share or Print, and print on ${data.isUS ? "Letter" : "A4"} paper. Print as many copies as you like for your family.</p>` : `<p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 16px">📲 Save it to your photos to use as a wallpaper or profile picture, or print it at home.</p>`}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px auto 24px"><tr><td align="center" style="background:linear-gradient(135deg,#8B6200,#C9960C,#F5D78E,#C9960C);border-radius:50px;padding:2px">
        <a href="${data.downloadUrl}" style="display:inline-block;background:#12100B;border-radius:50px;padding:14px 34px;font-family:Georgia,serif;font-size:16px;font-weight:700;color:#F5D78E;text-decoration:none">Download my ${what}</a></td></tr></table>
      ${coloring ? `<div style="border:2px solid ${GOLD};border-radius:14px;padding:14px 16px;margin:0 0 18px"><p style="font-size:16px;color:#FAF7F2;font-weight:700;margin:0 0 6px">🏆 Colouring competition</p><p style="font-size:14px;color:${TEXT};line-height:1.6;margin:0 0 10px">Your order includes one entry. When it's coloured in, send us a photo of it. The best colouring wins a surprise prize package worth over ${data.isUS ? "$120" : "£100"}, including a ${data.isUS ? "$60" : "£50"} gift card! Closes Mon 2 Nov, 8pm UK.</p><a href="${data.contestUrl}" style="color:${GOLD};font-weight:700">Enter the competition →</a></div>` : ""}
      ${coloring && data.xmasBase64 ? `<p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 14px">🎄 <b>Bonus:</b> your FREE Christmas ${data.isUS ? "coloring" : "colouring"} page is attached too. <a href="${data.downloadUrl}&which=xmas" style="color:${GOLD}">Download it here</a>.</p>` : ""}
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 6px">Love it? We can print the same cartoon on a blanket, mug or canvas: <a href="https://onjjem.com${data.isUS ? "/us/" : "/"}" style="color:${GOLD}">onjjem.com</a></p>
      <p style="font-size:12px;color:${MUTED};line-height:1.6;margin:14px 0 0">Any problems? Just reply to this email.</p>
    </td></tr>`;
  const { error } = await resend.emails.send({
    from: FROM(), to: data.to,
    subject: `🎃 Your ${what} is ready to download`,
    html: baseTemplate(`Your ${what} is attached.`, body),
    attachments: [{ filename: data.filename, content: data.base64 }, ...(data.xmasBase64 ? [{ filename: "christmas-colouring-page.png", content: data.xmasBase64 }] : [])],
  });
  if (error) throw new Error(error.message);
}

// £40 giveaway winner: Jemzcard code email.
export function giveawayWinnerEmail(data: { name: string; code: string }): { subject: string; html: string } {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const name = esc(((data.name || "").trim().split(/\s+/)[0] || "there").toLowerCase().replace(/(^|[-'])\p{L}/gu, (c) => c.toUpperCase()));
  const body = `
    <tr><td style="padding:36px 40px 28px">
      <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">You won! 🎉</p>
      <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#FAF7F2;margin:0 0 16px;line-height:1.25">Congratulations ${name}, you've won our £40 giveaway!</h1>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 18px">Out of 161 entries, your name was drawn at random. Your prize is a <b>£40 Jemzcard</b> to spend on any personalised gift at ONJJEM.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 18px"><tr><td style="border:2px dashed ${GOLD};border-radius:14px;padding:16px 30px;text-align:center">
        <div style="font-size:12px;color:${MUTED};letter-spacing:.12em;text-transform:uppercase">Your Jemzcard code</div>
        <div style="font-family:Georgia,serif;font-size:30px;font-weight:700;color:#F5D78E;letter-spacing:.08em;margin-top:6px">${esc(data.code)}</div>
      </td></tr></table>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 6px"><b>How to use it:</b> choose your gift, upload your photo, and at checkout tap <b>"Add promotion code"</b> and type the code. £40 comes straight off. It's one use, so we'd suggest using it on one order of £40 or more (perhaps a canvas or a Christmas gift).</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px auto 22px"><tr><td align="center" style="background:linear-gradient(135deg,#8B6200,#C9960C,#F5D78E,#C9960C);border-radius:50px;padding:2px">
        <a href="https://onjjem.com/" style="display:inline-block;background:#12100B;border-radius:50px;padding:14px 34px;font-family:Georgia,serif;font-size:16px;font-weight:700;color:#F5D78E;text-decoration:none">Choose my gift ✨</a></td></tr></table>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 6px">We'd love to see what you make. Tag us with <b>#JemziSpotted</b>!</p>
      <p style="font-size:12px;color:${MUTED};line-height:1.6;margin:14px 0 0">We'll never ask for card details to claim a prize. Just reply to this email if you need any help.</p>
    </td></tr>`;
  return { subject: "🎉 You won our £40 giveaway!", html: baseTemplate("Your £40 Jemzcard code is inside.", body) };
}

// Heads-up to the giveaway winner before their code is sent.
export function giveawayWinnerHeadsUpEmail(data: { name: string }): { subject: string; html: string } {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const name = esc(((data.name || "").trim().split(/\s+/)[0] || "there").toLowerCase().replace(/(^|[-'])\p{L}/gu, (c) => c.toUpperCase()));
  const li = (e: string, t: string) => `<tr><td style="padding:6px 10px 6px 0;font-size:20px;vertical-align:top">${e}</td><td style="padding:6px 0;font-size:15px;color:${TEXT};line-height:1.6">${t}</td></tr>`;
  const body = `
    <tr><td style="padding:36px 40px 28px">
      <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">You're our winner! 🎉</p>
      <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#FAF7F2;margin:0 0 16px;line-height:1.25">Congratulations ${name}, you've won our £40 giveaway!</h1>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 18px">Out of 161 entries, your name was drawn at random. Your personal <b>£40 Jemzcard code</b> will arrive by email on <b>Wednesday</b>.</p>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 8px">In the meantime, here are a few ideas for what you could make:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px">
        ${li("🖼️", "A canvas of your favourite photo, a lovely one for the living room")}
        ${li("☕", "A photo mug, or the magic mug that reveals your photo when you pour in a hot drink")}
        ${li("🎄", "Christmas gifts: personalised baubles, posters and blankets for the family")}
        ${li("🐶", "Pet bandanas and tags, if you have a furry friend")}
      </table>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 6px">Have a browse and pick out your photos ready for Wednesday. If you fancy something bigger, you can simply pay the difference, and lots of gifts are <b>15% off for Black Friday</b> right now.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px auto 22px"><tr><td align="center" style="background:linear-gradient(135deg,#8B6200,#C9960C,#F5D78E,#C9960C);border-radius:50px;padding:2px">
        <a href="https://onjjem.com/" style="display:inline-block;background:#12100B;border-radius:50px;padding:14px 34px;font-family:Georgia,serif;font-size:16px;font-weight:700;color:#F5D78E;text-decoration:none">Browse gift ideas ✨</a></td></tr></table>
      <p style="font-size:12px;color:${MUTED};line-height:1.6;margin:14px 0 0">We'll never ask for card details to claim a prize. Just reply to this email if you have any questions.</p>
    </td></tr>`;
  return { subject: "🎉 You've won our £40 giveaway!", html: baseTemplate("Your £40 Jemzcard code arrives on Wednesday.", body) };
}

// Giveaway runners-up who opted in to offers: consolation code + Christmas giveaway.
export function giveawayConsolationEmail(data: { name: string; code: string; country: string }): { subject: string; html: string } {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const name = esc(((data.name || "").trim().split(/\s+/)[0] || "there").toLowerCase().replace(/(^|[-'])\p{L}/gu, (c) => c.toUpperCase()));
  const us = data.country === "US";
  const shop = us ? "https://onjjem.com/us/" : "https://onjjem.com/";
  const body = `
    <tr><td style="padding:36px 40px 28px">
      <p style="font-size:12px;letter-spacing:.18em;color:${GOLD};text-transform:uppercase;margin:0 0 14px">A thank-you gift 💛</p>
      <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#FAF7F2;margin:0 0 16px;line-height:1.25">Hi ${name}, you didn't win this time, but we didn't want you to leave empty-handed</h1>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 18px">Thank you for entering our giveaway. Over 160 people took part and the winner has now been drawn. As a thank-you, here's <b>15% off</b> any personalised gift:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 18px"><tr><td style="border:2px dashed ${GOLD};border-radius:14px;padding:16px 30px;text-align:center">
        <div style="font-size:12px;color:${MUTED};letter-spacing:.12em;text-transform:uppercase">Your code</div>
        <div style="font-family:Georgia,serif;font-size:30px;font-weight:700;color:#F5D78E;letter-spacing:.08em;margin-top:6px">${esc(data.code)}</div>
        <div style="font-size:12px;color:${MUTED};margin-top:6px">Use by 30 November</div>
      </td></tr></table>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:0 0 6px">${us ? "" : "It even works on top of our Black Friday prices. "}Just tap <b>"Add promotion code"</b> at checkout. Perfect for Christmas presents: canvases, mugs, blankets, cushions and more, all made from your own photos.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px auto 14px"><tr><td align="center" style="background:linear-gradient(135deg,#8B6200,#C9960C,#F5D78E,#C9960C);border-radius:50px;padding:2px">
        <a href="${shop}" style="display:inline-block;background:#12100B;border-radius:50px;padding:14px 34px;font-family:Georgia,serif;font-size:16px;font-weight:700;color:#F5D78E;text-decoration:none">Use my 15% off ✨</a></td></tr></table>
      <p style="font-size:15px;color:${TEXT};line-height:1.7;margin:18px 0 6px">🎄 <b>Another chance to win:</b> our FREE Christmas giveaway is open now. Win a cartoon blanket of your family or pet, and everyone who adds a photo gets a free Christmas cartoon. <a href="https://onjjem.com/christmas-giveaway" style="color:#F5D78E">Enter here</a>.</p>
      <p style="font-size:12px;color:${MUTED};line-height:1.6;margin:14px 0 0">You're getting this because you said yes to offers when you entered our giveaway. <a href="mailto:onjjemgifts@gmail.com?subject=Unsubscribe" style="color:${MUTED}">Unsubscribe</a>.</p>
    </td></tr>`;
  return { subject: "💛 You didn't win, but here's 15% off", html: baseTemplate("A thank-you code for entering our giveaway.", body) };
}

// ── "Buy now, add your photo later" (Dec 2026) ───────────────────────────────
// kind: "link" right after paying, "reminder1" on day 2, "reminder2" on day 7,
// "received" once the photo is in, "refunded" if no photo came by day 14.
export async function sendPhotoLaterEmail(data: {
  kind: "link" | "reminder1" | "reminder2" | "received" | "refunded";
  customerEmail: string;
  customerName?: string;
  productName: string;
  uploadUrl: string;
  isUSD: boolean;
  amountPaid?: number;
}): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping photo-later email");
    return;
  }
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const first = (data.customerName || "").trim().split(/\s+/)[0];
  const hi = first ? `Hi ${esc(first)},` : "Hi there,";
  const item = esc(data.productName || "your gift");
  const money = data.amountPaid ? `${data.isUSD ? "$" : "£"}${(data.amountPaid / 100).toFixed(2)}` : "";
  const button = (label: string) => `
      <p style="margin:28px 0;text-align:center">
        <a href="${data.uploadUrl}" style="display:inline-block;background:${GOLD};color:#12100B;font-weight:700;padding:14px 28px;border-radius:8px;font-family:Arial,sans-serif">${label}</a>
      </p>`;
  const p = (t: string) => `<p style="font-size:15px;line-height:1.7;margin:0 0 16px">${t}</p>`;
  const small = (t: string) => `<p style="font-size:13px;line-height:1.6;color:${MUTED};margin:0">${t}</p>`;
  const head = (t: string) => `<p style="font-size:22px;color:${GOLD};margin:0 0 16px;font-weight:700">${t}</p>`;

  let subject = "";
  let pre = "";
  let body = "";
  if (data.kind === "link") {
    subject = "Thank you! Now add your photo 📸";
    pre = "Your order is paid. Add your photo and we'll start making it.";
    body = head("Thank you, your order is paid 🎁") + p(hi) +
      p(`Your <b>${item}</b> is reserved. The last step is your photo: tap the button, pick the photo you want, and we'll start making your gift straight away.`) +
      button("Add my photo →") +
      small("The sooner your photo arrives, the sooner your gift is made and posted. You can use this link on any phone or computer. Any questions? Just reply to this email.");
  } else if (data.kind === "reminder1") {
    subject = "Don't forget your photo 📸";
    pre = "Your gift is waiting for your photo.";
    body = head("Your gift is waiting for your photo 📸") + p(hi) +
      p(`We're ready to make your <b>${item}</b>, we just need the photo you'd like on it. It only takes a minute.`) +
      button("Add my photo →") +
      small("Can't decide which photo? Bright, close-up photos print best. Just reply if you'd like a hand.");
  } else if (data.kind === "reminder2") {
    subject = "Last reminder: add your photo 📸";
    pre = "Add your photo within 7 days or we'll refund you in full.";
    body = head("Last reminder about your photo") + p(hi) +
      p(`We still haven't got a photo for your <b>${item}</b>. Please add it in the next 7 days so we can make your gift.`) +
      button("Add my photo →") +
      small(`If no photo arrives within 7 days, we'll cancel the order and refund ${money || "your payment"} in full automatically. You don't need to do anything.`);
  } else if (data.kind === "received") {
    subject = "Got your photo! We're making your gift ✨";
    pre = "Your photo is in and your gift is being made.";
    body = head("Thank you, we've got your photo ✨") + p(hi) +
      p(`Your <b>${item}</b> is now being made. ${data.isUSD ? "Most orders arrive within 4 to 10 business days." : "It's made in 1 to 3 working days, then 1 to 3 days in the post."} We'll email you when it's on its way.`) +
      small("Any questions? Just reply to this email.");
  } else {
    subject = "Your ONJJEM order has been refunded";
    pre = "We didn't receive a photo, so we've refunded you in full.";
    body = head("We've refunded your order") + p(hi) +
      p(`We didn't receive a photo for your <b>${item}</b> within 14 days, so we've cancelled the order and refunded ${money || "your payment"} in full. It usually shows on your card within 5 to 10 working days.`) +
      small("Still want it? You're always welcome back at onjjem.com. Just reply to this email if anything's not right.");
  }

  const { error } = await resend.emails.send({ from: FROM(), to: data.customerEmail, subject, html: baseTemplate(pre, body) });
  if (error) logger.error({ error, kind: data.kind }, "Photo-later email failed");
  else logger.info({ to: data.customerEmail, kind: data.kind }, "Photo-later email sent");
}

export async function sendAdminText(subject: string, text: string): Promise<boolean> {
  const resend = getResend();
  const adminEmail = ADMIN();
  if (!resend || !adminEmail) return false;
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
  const { error } = await resend.emails.send({ from: FROM(), to: adminEmail, subject, html: `<pre style="font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap">${esc(text)}</pre>` });
  if (error) logger.error({ error }, "Admin text email failed");
  return !error;
}

// Christmas offer: free £10 gift card (one use, orders of £20+, valid to 31 March 2027).
export async function sendFreeGiftCardEmail(data: {
  customerEmail: string;
  customerName?: string;
  code: string;
}): Promise<void> {
  const resend = getResend();
  if (!resend) {
    logger.warn("RESEND_API_KEY not set — skipping free gift card email");
    return;
  }
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
  const first = (data.customerName || "").trim().split(/\s+/)[0];
  const hi = first ? `Hi ${esc(first)},` : "Hi there,";
  const code = esc(data.code);
  const body = `
      <p style="font-size:22px;color:${GOLD};margin:0 0 16px;font-weight:700">Your free £10 gift card 🎁</p>
      <p style="font-size:15px;line-height:1.7;margin:0 0 16px">${hi}</p>
      <p style="font-size:15px;line-height:1.7;margin:0 0 16px">Thank you for your order! As promised, here's your free £10 ONJJEM gift card. Keep it for yourself, or pass it on to someone as an extra little present.</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background:linear-gradient(135deg,#7a0016,#c8102e);border:2px solid ${GOLD};border-radius:12px;margin:8px 0 24px">
        <tr><td style="padding:22px 24px;text-align:center">
          <p style="font-size:13px;letter-spacing:.14em;color:#ffd66b;text-transform:uppercase;margin:0 0 8px">ONJJEM gift card</p>
          <p style="font-size:30px;color:#fff;font-weight:800;margin:0 0 12px">£10</p>
          <p style="display:inline-block;font-size:24px;letter-spacing:.12em;font-weight:800;color:#1a1a1a;background:#ffd66b;padding:10px 20px;border-radius:8px;margin:0 0 12px">${code}</p>
          <p style="font-size:13px;color:#fff;margin:0;line-height:1.6">Enter this code at checkout on onjjem.com.<br>One use, on an order of £20 or more, until 31 March 2027.</p>
        </td></tr>
      </table>
      <p style="font-size:13px;line-height:1.6;color:${MUTED};margin:0 0 24px">Your order confirmation comes in a separate email. Any questions? Just reply to this one.</p>
      <p style="font-size:14px;line-height:1.7;margin:0">P.S. Want Santa's visit to feel real this year? Try our <a href="https://apps.apple.com/app/santas-alibi/id6839371911" style="color:${GOLD}">Santa's Alibi</a> app 🎅</p>`;
  const { error } = await resend.emails.send({
    from: FROM(),
    to: data.customerEmail,
    subject: "Your free £10 gift card 🎁",
    html: baseTemplate("Here's your free £10 ONJJEM gift card. Thank you for your order!", body),
  });
  if (error) logger.error({ error }, "Free gift card email failed");
  else logger.info({ to: data.customerEmail }, "Free gift card email sent");
}
