#!/usr/bin/env node
/**
 * Regenerates data/star-catalog.v1.json from the HYG database.
 *
 * Usage:
 *   node scripts/build-star-catalog.mjs --hyg .catalog-src/hyg_v38.csv
 *
 * The script never invents values. Every field is copied from HYG or derived
 * arithmetically (nothing is interpolated), and missing values stay null. The
 * curated IAU-CSN positions in data/stars.ts stay authoritative for named
 * stars; they are not duplicated here, because the runtime merge drops a HYG
 * row that matches a curated star.
 *
 * Hybrid encoding: one array per star, fixed field order (see FIELDS), so the
 * generated file stays readable and compact.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

export const FIELDS = [
  "ra", // J2000 right ascension, hours
  "dec", // J2000 declination, degrees
  "mag", // V magnitude
  "hip", // Hipparcos number
  "name", // proper name, empty when unnamed
  "bayer", // Bayer abbreviation as published (e.g. "Alp", "Bet-1")
  "flam", // Flamsteed number as published
  "con", // IAU constellation abbreviation
  "spect", // spectral classification
  "ci", // B - V colour index
  "distPc", // distance in parsecs, null when missing or dubious
  "pmRa", // proper motion in RA, mas/yr (catalog convention)
  "pmDec", // proper motion in dec, mas/yr
];

const MAGNITUDE_LIMIT = 6.5;
/** A constellation-line star slightly fainter than the limit is still kept. */
const LINE_STAR_MAGNITUDE_LIMIT = 7;

/** Minimal RFC 4180 parser: HYG quotes fields and may embed commas. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];

    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }

  return rows;
}

function parseArgs(argv) {
  const args = {
    hyg: null,
    stars: resolve(ROOT, "data/stars.ts"),
    lines: resolve(ROOT, "data/constellation-lines.v1.json"),
    out: null,
  };

  for (let index = 2; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === "--hyg") args.hyg = resolve(argv[++index]);
    else if (flag === "--stars") args.stars = resolve(argv[++index]);
    else if (flag === "--lines") args.lines = resolve(argv[++index]);
    else if (flag === "--out") args.out = resolve(argv[++index]);
  }

  if (!args.hyg) {
    throw new Error("Pass --hyg <hyg_v38.csv> (uncompressed HYG v3 CSV).");
  }

  return args;
}

/** Curated names in data/stars.ts are matched by position, not by name. */
function readCuratedStars(path) {
  const source = readFileSync(path, "utf8").replace(/^[\s\S]*?export const CATALOG_STARS/, "");

  return [...source.matchAll(
    /name:\s*"([^"]+)",\s*rightAscension:\s*([0-9.]+),\s*declination:\s*(-?[0-9.]+),\s*magnitude:\s*(-?[0-9.]+)/g,
  )].map((match) => ({
    name: match[1],
    rightAscension: Number(match[2]),
    declination: Number(match[3]),
    magnitude: Number(match[4]),
  }));
}

function numberOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function textOrEmpty(value) {
  return typeof value === "string" ? value.trim() : "";
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function readLineStarHips(path) {
  const dataset = JSON.parse(readFileSync(path, "utf8"));
  const hips = new Set();

  for (const constellation of dataset.constellations ?? []) {
    for (const line of constellation.lines ?? []) {
      for (const hip of line) hips.add(hip);
    }
  }

  return hips;
}

function main() {
  const args = parseArgs(process.argv);
  const lineStarHips = readLineStarHips(args.lines);
  const raw = readFileSync(args.hyg);
  const checksum = createHash("sha256").update(raw).digest("hex");
  const rows = parseCsv(raw.toString("utf8"));
  const header = rows[0].map((name) => name.trim());
  const column = Object.fromEntries(header.map((name, index) => [name, index]));

  for (const required of ["ra", "dec", "mag", "proper", "bayer", "flam", "con", "spect", "ci", "dist", "pmra", "pmdec", "comp"]) {
    if (column[required] === undefined) {
      throw new Error(`HYG file is missing the "${required}" column.`);
    }
  }

  const curated = readCuratedStars(args.stars);
  if (curated.length < 100) {
    throw new Error(`Parsed only ${curated.length} curated stars from data/stars.ts.`);
  }

  const stars = [];
  const matchedCurated = new Set();
  let skippedSecondary = 0;
  let skippedFaint = 0;
  let skippedMissing = 0;

  for (const row of rows.slice(1)) {
    if (row.length < header.length) continue;

    const hip = numberOrNull(row[column.hip]);
    const magnitude = numberOrNull(row[column.mag]);
    const rightAscension = numberOrNull(row[column.ra]);
    const declination = numberOrNull(row[column.dec]);
    const proper = textOrEmpty(row[column.proper]);

    // Sol is the observer, not a catalog object.
    if (hip === null || proper === "Sol") continue;
    if (rightAscension === null || declination === null || magnitude === null) {
      skippedMissing++;
      continue;
    }
    const keepForConstellationLine =
      lineStarHips.has(hip) && magnitude <= LINE_STAR_MAGNITUDE_LIMIT;
    if (magnitude > MAGNITUDE_LIMIT && !keepForConstellationLine) {
      skippedFaint++;
      continue;
    }
    // Component "2" is the secondary of a double star. Those coordinates are
    // arcseconds from the primary and would render as one merged point.
    if (row[column.comp] === "2") {
      skippedSecondary++;
      continue;
    }

    // Note which curated star this row belongs to so the report can prove the
    // overlay covered every curated entry; the runtime merge is positional.
    for (const star of curated) {
      if (matchedCurated.has(star.name)) continue;
      const hours = Math.abs(rightAscension - star.rightAscension);
      const dec = Math.abs(declination - star.declination);
      if (
        Math.min(hours, 24 - hours) * 15 < 0.05 &&
        dec < 0.05 &&
        Math.abs(magnitude - star.magnitude) < 0.75
      ) {
        matchedCurated.add(star.name);
        break;
      }
    }

    const distPc = numberOrNull(row[column.dist]);
    stars.push([
      round(rightAscension, 6),
      round(declination, 6),
      round(magnitude, 2),
      hip,
      proper,
      textOrEmpty(row[column.bayer]),
      textOrEmpty(row[column.flam]),
      textOrEmpty(row[column.con]),
      textOrEmpty(row[column.spect]),
      numberOrNull(row[column.ci]) === null ? null : round(Number(row[column.ci]), 3),
      distPc === null || distPc <= 0 || distPc >= 100000 ? null : round(distPc, 2),
      numberOrNull(row[column.pmra]),
      numberOrNull(row[column.pmdec]),
    ]);
  }

  stars.sort((left, right) => left[2] - right[2] || left[0] - right[0]);

  const dataset = {
    source: {
      catalog: "HYG Database v3.8",
      file: "hyg_v38.csv.gz",
      url: "https://github.com/astronexus/HYG-Database/tree/main/hyg/v3",
      license: "CC BY-SA 4.0",
      retrieved: "2026-12-13",
      sourceSha256: checksum,
      equinox: "J2000.0",
      epoch: "J2000.0",
      astrometry: "Hipparcos, as compiled by HYG v3.8",
      note:
        "Proper motions are the catalog values in mas/yr. Positions are not precessed or space-motion corrected in this file; the runtime applies both.",
    },
    filter: {
      maxVMagnitude: MAGNITUDE_LIMIT,
      lineStarMagnitudeLimit: LINE_STAR_MAGNITUDE_LIMIT,
      excluded:
        "Sol, secondary components (comp = 2), missing positions/magnitudes, and stars fainter than the limit unless a constellation line uses them",
      count: stars.length,
      skippedSecondary,
      skippedFaint,
      skippedMissing,
      curatedStarsMatched: matchedCurated.size,
      curatedStars: curated.length,
    },
    fields: FIELDS,
    stars,
  };

  const out = args.out ?? resolve(ROOT, "data/star-catalog.v1.json");
  writeFileSync(out, `${JSON.stringify(dataset)}\n`);

  const unmatched = curated
    .map((star) => star.name)
    .filter((name) => !matchedCurated.has(name));

  console.log(
    JSON.stringify(
      {
        out,
        bytes: readFileSync(out).length,
        count: stars.length,
        skippedSecondary,
        skippedFaint,
        skippedMissing,
        curatedMatched: `${matchedCurated.size}/${curated.length}`,
        unmatched,
      },
      null,
      2,
    ),
  );

  if (unmatched.length > 0) {
    console.warn(
      `Warning: ${unmatched.length} curated stars had no HYG match within 0.05° / 0.75 mag.`,
    );
  }
}

main();
