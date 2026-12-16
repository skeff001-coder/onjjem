import { Router, type Request, type Response } from "express";
import { getHeld, releaseWithPhoto } from "../fulfilment/photoLater";
import { logger } from "../lib/logger";

const router = Router();
const okToken = (t: string) => /^[A-Za-z0-9_-]{16,40}$/.test(t);

// GET /api/photo-later/:token — what the "add your photo" page needs to know.
router.get("/photo-later/:token", async (req: Request, res: Response) => {
  const token = String(req.params.token || "");
  if (!okToken(token)) { res.status(404).json({ error: "This link isn't valid." }); return; }
  try {
    const row = await getHeld(token);
    if (!row) { res.status(404).json({ error: "We couldn't find this order. Please reply to your order email and we'll help." }); return; }
    const first = (row.customer_name || "").trim().split(/\s+/)[0] || "";
    res.json({
      status: row.status === "waiting" ? "waiting" : row.status === "refunded" ? "refunded" : "done",
      sku: row.sku,
      productName: row.product_name,
      firstName: first,
    });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "photo-later lookup failed");
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// POST /api/photo-later/:token — the finished print file for a paid order.
router.post("/photo-later/:token", async (req: Request, res: Response) => {
  const token = String(req.params.token || "");
  if (!okToken(token)) { res.status(404).json({ error: "This link isn't valid." }); return; }
  const body = req.body as { photoBase64?: string; confirmedCartoonBase64?: string };
  // Same rule as checkout: an approved cartoon is what gets printed, otherwise the photo.
  const print = String(body.confirmedCartoonBase64 || body.photoBase64 || "");
  const isImage = /^data:image\/(png|jpe?g|webp);base64,/.test(print) || /^[A-Za-z0-9+/=]{1000,}$/.test(print.slice(0, 2000));
  if (!isImage || print.length < 2000) { res.status(400).json({ error: "Please add your photo first 📸" }); return; }
  if (print.length > 28 * 1024 * 1024) { res.status(413).json({ error: "That photo is too big. Please try a smaller one." }); return; }
  try {
    const result = await releaseWithPhoto(token, print);
    if (result === "not_found") { res.status(404).json({ error: "We couldn't find this order. Please reply to your order email and we'll help." }); return; }
    if (result === "refunded") { res.status(409).json({ error: "This order was refunded because no photo arrived within 14 days. You're welcome to order again." }); return; }
    if (result === "done") { res.status(409).json({ error: "We've already got the photo for this order, and it's being made. 🎁" }); return; }
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err), token }, "photo-later upload failed");
    res.status(500).json({ error: "Sorry, that didn't send. Please try again, or reply to your order email." });
  }
});

export default router;
