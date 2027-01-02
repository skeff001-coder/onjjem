import { spawn } from "node:child_process";
import { chmod } from "node:fs/promises";
import { createRequire } from "node:module";

let cached: string | null = null;

/** The bundled ffmpeg, or whatever is on the machine if that isn't installed. */
export async function findFfmpeg(): Promise<string> {
  if (cached) return cached;
  let found = process.env.FFMPEG_PATH || "";
  if (!found) {
    try {
      found = createRequire(import.meta.url)("@ffmpeg-installer/ffmpeg").path;
      await chmod(found, 0o755).catch(() => {});
    } catch {
      found = "ffmpeg";
    }
  }
  cached = found;
  return found;
}

/** Pipe a buffer through ffmpeg and collect what comes out. */
export async function pipeFfmpeg(args: string[], input: Buffer, timeoutMs = 20_000): Promise<Buffer> {
  const bin = await findFfmpeg();
  return new Promise((resolve, reject) => {
    const child = spawn(bin, ["-hide_banner", "-loglevel", "error", ...args], { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let tail = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (d) => out.push(d));
    child.stderr.on("data", (d) => (tail = (tail + d).slice(-800)));
    child.stdin.on("error", () => {});
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`ffmpeg exited ${code}: ${tail}`));
    });
    child.stdin.end(input);
  });
}
