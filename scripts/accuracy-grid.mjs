/**
 * Build grid overlays for the scanner accuracy benchmark.
 *
 * The /accuracy page scores a photo in the same 640x360 cover crop the scanner
 * captures, so annotations must be made on that crop, not on the original file.
 * This script writes the crop with gridlines and percentage labels so a person
 * can read a point's coordinates directly.
 *
 *   node scripts/accuracy-grid.mjs                  # every photo in the dataset
 *   node scripts/accuracy-grid.mjs sunset.jpg       # one photo
 *   node scripts/accuracy-grid.mjs --halves         # 4x zoom, left and right half
 *   node scripts/accuracy-grid.mjs --halves city.jpg
 *
 * "--halves" writes <id>-left.png and <id>-right.png, each a 4x zoom of half the
 * crop, for skylines with towers or gaps that a full frame cannot resolve.
 *
 * Output goes to public/test-images/grid/; these are review aids and are not
 * part of the benchmark itself.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const imagesDir = join(root, "public", "test-images");
const outDir = join(imagesDir, "grid");

const FRAME_WIDTH = 640;
const FRAME_HEIGHT = 360;

const args = process.argv.slice(2);
const halves = args.includes("--halves");
const only = args.filter((arg) => !arg.startsWith("--"));

const dataset = JSON.parse(
  await readFile(join(imagesDir, "accuracy-dataset.json"), "utf8"),
);

const entries = dataset.entries.filter(
  (entry) =>
    only.length === 0 || only.includes(entry.id) || only.includes(entry.file),
);

await mkdir(outDir, { recursive: true });

/**
 * Gridlines for one region of the crop, drawn at the output pixel size so the
 * overlay is never rescaled (sharp composites after resizing).
 */
function gridSvg({ xFrom, xTo, step, outWidth, outHeight }) {
  const lines = [];
  const xSpan = xTo - xFrom;

  for (let percent = xFrom; percent <= xTo + 0.001; percent += step / 2) {
    const major = (percent - xFrom) % step === 0;
    const x = ((percent - xFrom) / xSpan) * outWidth;

    lines.push(
      `<line x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${outHeight}" stroke="#ff2d95" stroke-width="${major ? 2 : 1}" opacity="${major ? "0.55" : "0.25"}"/>`,
      `<text x="${(x + 3).toFixed(1)}" y="20" font-family="monospace" font-size="15" fill="#ff2d95">${Math.round(percent * 10) / 10}</text>`,
    );
  }

  for (let percent = 0; percent <= 100; percent += step / 2) {
    const major = percent % step === 0;
    const y = (percent / 100) * outHeight;

    lines.push(
      `<line x1="0" y1="${y.toFixed(1)}" x2="${outWidth}" y2="${y.toFixed(1)}" stroke="#00e5ff" stroke-width="${major ? 2 : 1}" opacity="${major ? "0.55" : "0.25"}"/>`,
      `<text x="3" y="${(y - 4).toFixed(1)}" font-family="monospace" font-size="15" fill="#00e5ff">${percent}</text>`,
    );
  }

  return Buffer.from(
    `<svg width="${outWidth}" height="${outHeight}" xmlns="http://www.w3.org/2000/svg">${lines.join("")}</svg>`,
  );
}

async function render(baseBuffer, { xFrom, xTo, step, suffix }) {
  const outWidth = 1280;
  const outHeight = suffix === "" ? 720 : 1440;

  const scaled = await sharp(baseBuffer)
    .resize(outWidth, outHeight, { kernel: "nearest" })
    .toBuffer();

  const out = join(outDir, suffix);
  await writeFile(
    out,
    await sharp(scaled)
      .composite([
        { input: gridSvg({ xFrom, xTo, step, outWidth, outHeight }) },
      ])
      .png()
      .toBuffer(),
  );

  console.log(out);
}

for (const entry of entries) {
  const source = join(imagesDir, entry.file);
  const metadata = await sharp(source).metadata();

  // Same cover-crop maths as buildFrame() in app/(diagnostics)/accuracy/page.tsx.
  const scale = Math.max(
    FRAME_WIDTH / metadata.width,
    FRAME_HEIGHT / metadata.height,
  );
  const width = Math.round(metadata.width * scale);
  const height = Math.round(metadata.height * scale);
  const left = Math.round((FRAME_WIDTH - width) / 2);
  const top = Math.round((FRAME_HEIGHT - height) / 2);

  const crop = await sharp(source)
    .resize(width, height, { fit: "fill" })
    .extract({ left: -left, top: -top, width: FRAME_WIDTH, height: FRAME_HEIGHT })
    .toColourspace("srgb")
    .toBuffer();

  if (!halves) {
    await render(crop, { xFrom: 0, xTo: 100, step: 10, suffix: `${entry.id}.png` });
    continue;
  }

  for (const side of ["left", "right"]) {
    const half = await sharp(crop)
      .extract({
        left: side === "left" ? 0 : FRAME_WIDTH / 2,
        top: 0,
        width: FRAME_WIDTH / 2,
        height: FRAME_HEIGHT,
      })
      .toBuffer();

    await render(half, {
      xFrom: side === "left" ? 0 : 50,
      xTo: side === "left" ? 50 : 100,
      step: 5,
      suffix: `${entry.id}-${side}.png`,
    });
  }
}
