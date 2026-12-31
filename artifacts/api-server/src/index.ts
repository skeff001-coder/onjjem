import app from "./app";
import { logger } from "./lib/logger";
import { startPhotoLaterJobs } from "./fulfilment/photoLater";
import { runGiftReminders } from "./routes/giftReminders";
import { runTimeCapsules } from "./routes/cartoonPack";
const rawPort = process.env["PORT"];
if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}
const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}
app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }
  logger.info({ port }, "Server listening");
  startPhotoLaterJobs();
  // Gift reminders and time capsules: checked every hour, sent between 8am and 8pm UK.
  const hourly = async () => {
    for (const job of [runGiftReminders, runTimeCapsules]) {
      try { await job(); } catch (err) { logger.error({ err: err instanceof Error ? err.message : String(err) }, "Hourly job failed"); }
    }
  };
  setTimeout(hourly, 90_000);
  setInterval(hourly, 60 * 60 * 1000);
});

