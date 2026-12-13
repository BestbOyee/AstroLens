#!/usr/bin/env node
/**
 * Regenerates data/constellation-lines.v1.json from the Stellarium modern sky
 * culture.
 *
 * Usage:
 *   node scripts/build-constellation-lines.mjs --index .catalog-src/stellarium-modern.json
 *
 * Each constellation keeps the published HIP polylines (consecutive pairs are
 * drawn as segments). No line is invented, and no artist illustration is
 * imported. Text and data are CC BY-SA 4.0, so the attribution block travels
 * with the generated file.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

function parseArgs(argv) {
  const args = {
    index: null,
    constellations: resolve(ROOT, "data/constellations.ts"),
    out: null,
  };

  for (let index = 2; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === "--index") args.index = resolve(argv[++index]);
    else if (flag === "--constellations") args.constellations = resolve(argv[++index]);
    else if (flag === "--out") args.out = resolve(argv[++index]);
  }

  if (!args.index) {
    throw new Error("Pass --index <stellarium modern index.json>.");
  }

  return args;
}

function readConstellationNames(path) {
  const source = readFileSync(path, "utf8");
  const names = {};

  for (const match of source.matchAll(
    /abbreviation:\s*"([^"]+)",\s*name:\s*"([^"]+)"/g,
  )) {
    names[match[1]] = match[2];
  }

  return names;
}

function main() {
  const args = parseArgs(process.argv);
  const raw = readFileSync(args.index);
  const checksum = createHash("sha256").update(raw).digest("hex");
  const data = JSON.parse(raw.toString("utf8"));
  const knownNames = readConstellationNames(args.constellations);

  if (!Array.isArray(data.constellations)) {
    throw new Error("Stellarium index.json has no constellations array.");
  }

  const constellations = data.constellations.map((constellation) => {
    const abbreviation = String(constellation.id).split(" ").pop();
    const lines = (constellation.lines ?? []).map((line) => line.map(Number));

    if (!knownNames[abbreviation]) {
      throw new Error(`Unknown constellation abbreviation: ${abbreviation}`);
    }
    if (lines.length === 0) {
      throw new Error(`${abbreviation} has no line pattern.`);
    }
    for (const line of lines) {
      if (line.length < 2 || line.some((hip) => !Number.isInteger(hip) || hip <= 0)) {
        throw new Error(`${abbreviation} has an invalid HIP polyline.`);
      }
    }

    return {
      abbreviation,
      name: knownNames[abbreviation],
      lines,
    };
  });

  if (constellations.length !== 88) {
    throw new Error(`Expected 88 constellations, found ${constellations.length}.`);
  }

  const sorted = constellations.sort((left, right) =>
    left.abbreviation.localeCompare(right.abbreviation),
  );

  const hips = new Set();
  for (const constellation of sorted) {
    for (const line of constellation.lines) {
      for (const hip of line) hips.add(hip);
    }
  }

  const dataset = {
    source: {
      catalog: "Stellarium modern sky culture",
      file: "skycultures/modern/index.json",
      url: "https://github.com/Stellarium/stellarium/tree/master/skycultures/modern",
      license: "CC BY-SA 4.0",
      retrieved: "2026-12-13",
      sourceSha256: checksum,
      note:
        "Constellation line patterns as published by Stellarium. Each line is a HIP polyline; consecutive stars form one segment. Illustrations are not imported.",
    },
    counts: {
      constellations: sorted.length,
      lineStars: hips.size,
    },
    constellations: sorted,
  };

  const out = args.out ?? resolve(ROOT, "data/constellation-lines.v1.json");
  writeFileSync(out, `${JSON.stringify(dataset)}\n`);

  console.log(
    JSON.stringify(
      {
        out,
        bytes: readFileSync(out).length,
        constellations: sorted.length,
        lineStars: hips.size,
      },
      null,
      2,
    ),
  );
}

main();
