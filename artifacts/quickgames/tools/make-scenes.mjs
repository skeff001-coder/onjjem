// Draws the eight worlds and saves them to assets/scenes, with small previews for the picker.
// Needs Chrome, playwright and sharp:  node tools/make-scenes.mjs [world,world]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(process.env.TOOLS_DIR || import.meta.url);
const { chromium } = require('playwright');
const sharp = require('sharp');

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..', 'assets', 'scenes');
const only = process.argv[2] ? process.argv[2].split(',') : null;

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const page = await browser.newPage();
page.on('pageerror', (e) => { throw e; });
await page.setContent('<html></html>');
await page.addScriptTag({ path: path.join(here, 'scenes.js') });
const worlds = only || (await page.evaluate(() => window.SCENE_WORLDS));

for (const world of worlds) {
  const dir = path.join(out, world);
  fs.mkdirSync(dir, { recursive: true });
  const raw = {};
  for (const kind of ['sky', 'far', 'mid', 'near', 'ground']) {
    const url = await page.evaluate(([w, k]) => window.drawScene(w, k), [world, kind]);
    raw[kind] = Buffer.from(url.split(',')[1], 'base64');
  }
  await sharp(raw.sky).flatten().jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(path.join(dir, 'sky.jpg'));
  for (const kind of ['far', 'mid', 'near', 'ground'])
    await sharp(raw[kind]).png({ palette: true, quality: 92, effort: 10, colours: 256, dither: 0.9 }).toFile(path.join(dir, `${kind}.png`));

  // Square preview: the same layers stacked the way the game stacks them.
  const S = 1, W = 440, H = 620;
  const strip = async (kind, w, h, bottom, left) => {
    const im = await sharp(raw[kind]).resize(w * S, h * S).toBuffer();
    return { input: await sharp(im).extract({ left: left * S, top: 0, width: W * S, height: h * S }).toBuffer(), left: 0, top: (H - bottom - h) * S };
  };
  const full = await sharp(raw.sky).resize(W, Math.round((W * 956) / 440)).extract({ left: 0, top: 956 - H - 60, width: W, height: H }).composite([
    await strip('far', 720, 420, 80, 120), await strip('mid', 640, 340, 80, 60), await strip('near', 560, 230, 78, 40), await strip('ground', 480, 104, 0, 20),
  ]).png().toBuffer();
  await sharp(full).extract({ left: 0, top: H - 460, width: W, height: W }).resize(360, 360).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(dir, 'thumb.jpg'));
  console.log(world, fs.readdirSync(dir).map((f) => `${f} ${Math.round(fs.statSync(path.join(dir, f)).size / 1024)}K`).join('  '));
}
await browser.close();
