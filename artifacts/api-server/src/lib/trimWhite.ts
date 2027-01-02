import sharp from "sharp";

/** Never take more than this share of the picture off any one side. */
const MOST = 0.12;

/**
 * Cuts plain white strips off the edges of a photo (screenshots and some cartoons have
 * them) so they don't show in videos. A side that is white further in than MOST is a
 * real white background, and is left alone.
 */
export async function trimWhiteEdges(input: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(input).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;

  const white = (x: number, y: number) => {
    const i = (y * width + x) * channels;
    return data[i]! > 244 && data[i + 1]! > 244 && data[i + 2]! > 244;
  };
  const plain = (length: number, at: (k: number) => boolean) => {
    let spare = length * 0.02;
    for (let k = 0; k < length; k++) if (!at(k) && --spare < 0) return false;
    return true;
  };
  const strip = (side: number, line: (n: number) => boolean) => {
    const limit = Math.floor(side * MOST);
    let n = 0;
    while (n <= limit && line(n)) n++;
    // Two extra pixels take the soft edge between the strip and the picture.
    return n === 0 || n > limit ? 0 : n + 2;
  };

  const top = strip(height, (n) => plain(width, (x) => white(x, n)));
  const bottom = strip(height, (n) => plain(width, (x) => white(x, height - 1 - n)));
  const left = strip(width, (n) => plain(height, (y) => white(n, y)));
  const right = strip(width, (n) => plain(height, (y) => white(width - 1 - n, y)));
  if (!top && !bottom && !left && !right) return input;

  return sharp(input)
    .extract({ left, top, width: width - left - right, height: height - top - bottom })
    .png({ compressionLevel: 1 })
    .toBuffer();
}
