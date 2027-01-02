import { Router, type Request, type Response } from "express";
import { rateLimit } from "../middlewares/rateLimit";
import { CHARACTER_VOICES, getCharacter, speakInCharacter, toMp3 } from "../lib/characterVoice";
import { cleanScript } from "../lib/script";

//   POST /character-voice       { lines, persona } -> { base64, mimeType }   the Listen button
//   GET  /voice-test            a page for hearing every character without a new app build
//   GET  /voice-test/:persona   the sample for one character

const router = Router();
// A Roast Battle plays four clips, so this allows about 20 battles per person.
const limit = rateLimit({ windowMs: 10 * 60 * 1000, max: 80 });

router.post("/character-voice", limit, async (req: Request, res: Response) => {
  const lines = cleanScript(req.body?.lines);
  if (!lines) {
    res.status(400).json({ error: "lines must hold 1 to 45 words" });
    return;
  }
  try {
    const take = await speakInCharacter(lines, String(req.body?.persona), (e) =>
      req.log.error({ err: e }, "Custom character voice failed, using the backup voice"),
    );
    res.json({ base64: (await toMp3(take)).toString("base64"), mimeType: "audio/mpeg" });
  } catch (e) {
    req.log.error({ err: e }, "Character voice failed");
    res.status(502).json({ error: "The voice couldn't be made" });
  }
});

router.get("/voice-test/:persona", limit, async (req: Request, res: Response) => {
  const id = String(req.params.persona);
  if (!Object.hasOwn(CHARACTER_VOICES, id)) {
    res.status(404).end();
    return;
  }
  try {
    const take = await speakInCharacter(getCharacter(id).voice.sample, id, (e) =>
      req.log.error({ err: e }, "Custom character voice failed, using the backup voice"),
    );
    res.setHeader("X-Voice", take.custom ? "custom" : "backup");
    res.setHeader("Cache-Control", "no-store");
    res.type("audio/mpeg").send(await toMp3(take));
  } catch (e) {
    req.log.error({ err: e }, "Character voice failed");
    res.status(502).end();
  }
});

router.get("/voice-test", (_req: Request, res: Response) => {
  const cards = Object.entries(CHARACTER_VOICES)
    .map(
      ([id, v]) =>
        `<section><h2>${v.label}</h2><p>${v.sample.join(" ")}</p><button data-id="${id}">Play</button><audio controls hidden></audio><small></small></section>`,
    )
    .join("");
  res.setHeader("X-Robots-Tag", "noindex");
  res.type("html").send(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>What's Up Dog! voices</title>
<style>body{font:17px/1.45 system-ui;background:#fbf3e3;color:#2b1a10;margin:0 auto;padding:20px;max-width:560px}section{background:#fff9ed;border:3px solid #2b1a10;border-radius:18px;padding:16px;margin:0 0 16px}h2{margin:0;font-size:20px}p{margin:6px 0 12px}button{font:700 17px system-ui;background:#ffc933;color:#2b1a10;border:3px solid #2b1a10;border-radius:14px;padding:12px 20px;width:100%}button:disabled{opacity:.6}audio{width:100%;margin-top:12px}audio[hidden]{display:none}small{display:block;margin-top:8px}</style>
<h1>Hear the voices</h1><p>The first play of each voice can take up to a minute while it is created.</p>${cards}
<script>document.querySelectorAll("button").forEach(function(b){var s=b.parentNode,a=s.querySelector("audio"),n=s.querySelector("small");b.onclick=async function(){if(a.src){a.currentTime=0;a.play();return}b.disabled=true;b.textContent="Making the voice...";n.textContent="";try{var r=await fetch("/api/voice-test/"+b.dataset.id);if(!r.ok)throw 0;if(r.headers.get("X-Voice")==="backup")n.textContent="Backup voice: the custom one could not be made.";a.src=URL.createObjectURL(await r.blob());a.hidden=false;b.textContent="Play again";a.play().catch(function(){b.textContent="Ready. Tap to play"})}catch(e){b.textContent="Play";n.textContent="That did not work. Please try again."}b.disabled=false}})</script></html>`);
});

export default router;
