#!/usr/bin/env node
/**
 * Regenerates data/deep-sky-catalog.v1.json from OpenNGC.
 *
 * Usage:
 *   node scripts/build-deep-sky-catalog.mjs --openngc .catalog-src/openngc.csv
 *
 * Only Messier objects are imported for now. Each record keeps the published
 * right ascension, declination, constellation, angular dimensions, magnitude
 * band, and catalogue identifiers; nothing is interpolated. Objects already in
 * data/objects.ts are excluded by position (within 0.05°), so the curated
 * entries stay the single source for those ids.
 *
 * M24 (a Milky Way star cloud) and M73 (an asterism) are skipped because the
 * app has no star-cloud/asterism object category; M40 (a double star) is absent
 * from OpenNGC's Messier rows. They are reported in the output, not silently
 * dropped.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

/** OpenNGC type codes → the app's object categories. */
const TYPE_MAP = {
  G: "galaxy",
  GPair: "galaxy",
  GTrpl: "galaxy",
  GGroup: "galaxy",
  OCl: "cluster",
  GCl: "cluster",
  "Cl+N": "cluster",
  PN: "nebula",
  HII: "nebula",
  SNR: "nebula",
  RfN: "nebula",
  Neb: "nebula",
};

const TYPE_LABEL = {
  galaxy: "Galaxy",
  nebula: "Nebula",
  cluster: "Star cluster",
};

/** Type-level observing heuristics, matching the curated catalog's ranges. */
const TYPE_DEFAULTS = {
  galaxy: { bestViewingAltitude: 30, lightPollutionSensitivity: 1 },
  nebula: { bestViewingAltitude: 25, lightPollutionSensitivity: 0.85 },
  cluster: { bestViewingAltitude: 20, lightPollutionSensitivity: 0.5 },
};

function parseArgs(argv) {
  const args = { openngc: null, objects: resolve(ROOT, "data/objects.ts"), out: null };

  for (let index = 2; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === "--openngc") args.openngc = resolve(argv[++index]);
    else if (flag === "--objects") args.objects = resolve(argv[++index]);
    else if (flag === "--out") args.out = resolve(argv[++index]);
  }

  if (!args.openngc) {
    throw new Error("Pass --openngc <NGC.csv> from the OpenNGC database.");
  }

  return args;
}

/** Curated deep-sky entries are excluded by position, not by name. */
function readCuratedPositions(path) {
  const source = readFileSync(path, "utf8");
  const positions = [];

  // Each catalog object is one two-space-indented block; solar-system objects
  // have no rightAscension and are skipped here.
  for (const block of source.split(/\n  \{\n/).slice(1)) {
    const id = /id:\s*"([^"]+)"/.exec(block)?.[1];
    const rightAscension = /rightAscension:\s*([0-9.]+)/.exec(block)?.[1];
    const declination = /declination:\s*(-?[0-9.]+)/.exec(block)?.[1];

    if (!id || !rightAscension || !declination) continue;

    positions.push({
      id,
      rightAscension: Number(rightAscension),
      declination: Number(declination),
    });
  }

  return positions;
}

/** Reads the IAU abbreviation → English name pairs from data/constellations.ts. */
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

function parseRightAscension(value) {
  const [hours, minutes, seconds] = value.split(":").map(Number);
  if (![hours, minutes, seconds].every(Number.isFinite)) return null;

  return hours + minutes / 60 + seconds / 3600;
}

function parseDeclination(value) {
  const sign = value.startsWith("-") ? -1 : 1;
  const [degrees, minutes, seconds] = value
    .replace(/^[+-]/, "")
    .split(":")
    .map(Number);
  if (![degrees, minutes, seconds].every(Number.isFinite)) return null;

  return sign * (degrees + minutes / 60 + seconds / 3600);
}

function numberOrNull(value) {
  if (value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function angularDistanceDegrees(raA, decA, raB, decB) {
  const deltaRa = Math.min(Math.abs(raA - raB), 24 - Math.abs(raA - raB));
  const cosDec = Math.max(
    0.01,
    Math.cos((((decA + decB) / 2) * Math.PI) / 180),
  );

  return Math.hypot(deltaRa * 15 * cosDec, decA - decB);
}

function main() {
  const args = parseArgs(process.argv);
  const raw = readFileSync(args.openngc);
  const checksum = createHash("sha256").update(raw).digest("hex");
  const lines = raw.toString("utf8").split("\n");
  const header = lines[0].split(";").map((name) => name.trim());
  const column = Object.fromEntries(header.map((name, index) => [name, index]));
  const required = ["Name", "Type", "RA", "Dec", "Const", "MajAx", "MinAx", "B-Mag", "V-Mag", "M", "NGC", "IC", "Common names", "Hubble"];
  for (const field of required) {
    if (column[field] === undefined) {
      throw new Error(`OpenNGC file is missing the "${field}" column.`);
    }
  }

  const CONSTELLATION_NAMES = readConstellationNames(
    resolve(ROOT, "data/constellations.ts"),
  );
  const curated = readCuratedPositions(args.objects);
  const objects = [];
  const skipped = [];
  const existing = [];

  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const row = line.split(";");
    const messier = numberOrNull(row[column.M]);
    if (messier === null) continue;

    const name = row[column.Name].trim();
    const typeCode = row[column.Type].trim();
    const mappedType = TYPE_MAP[typeCode];
    const rightAscension = parseRightAscension(row[column.RA]);
    const declination = parseDeclination(row[column.Dec]);

    if (!mappedType) {
      skipped.push({ messier, name, typeCode, reason: "no matching object category" });
      continue;
    }
    if (rightAscension === null || declination === null) {
      skipped.push({ messier, name, typeCode, reason: "unparseable coordinates" });
      continue;
    }

    const duplicate = curated.find(
      (entry) =>
        angularDistanceDegrees(
          entry.rightAscension,
          entry.declination,
          rightAscension,
          declination,
        ) < 0.05,
    );
    if (duplicate) {
      existing.push({ messier, name, curatedId: duplicate.id });
      continue;
    }

    const constellationAbbreviation = row[column.Const].trim();
    const constellationName =
      CONSTELLATION_NAMES[constellationAbbreviation] ?? null;
    // OpenNGC separates names with ";", but one entry can still hold several
    // comma-separated names ("Amas de l'Ecu de Sobieski,Wild Duck Cluster").
    // Split those too so each name is its own record and the display name is
    // not a comma-joined list.
    const commonNames = row[column["Common names"]]
      .split(/[;,]/)
      .map((entry) => entry.trim())
      .filter(Boolean);
    const displayName = commonNames[0] ?? `M${messier}`;
    // OpenNGC's own NGC/IC column can be blank when the row's Name is the
    // primary designation (e.g. M63 is `NGC5055` with no cross-reference).
    const ngc = row[column.NGC].trim() || (/^NGC\d+$/.test(name) ? name.slice(3) : "");
    const ic = row[column.IC].trim() || (/^IC\d+$/.test(name) ? name.slice(2) : "");
    const catalogIds = [`M${messier}`];
    if (ngc) catalogIds.push(`NGC ${ngc}`);
    if (ic) catalogIds.push(`IC ${ic}`);

    const vMagnitude = numberOrNull(row[column["V-Mag"]]);
    const bMagnitude = numberOrNull(row[column["B-Mag"]]);
    const magnitude = vMagnitude ?? bMagnitude;
    const magnitudeBand = vMagnitude !== null ? "V" : bMagnitude !== null ? "B" : null;

    const majorAxis = numberOrNull(row[column.MajAx]);
    const minorAxis = numberOrNull(row[column.MinAx]);
    const hubbleType = row[column.Hubble].trim();
    const defaults = TYPE_DEFAULTS[mappedType];
    const typeLabel = `${TYPE_LABEL[mappedType]}${hubbleType ? ` (${hubbleType})` : ""}`;
    const description = `${typeLabel} in ${constellationName ?? constellationAbbreviation}, catalogued as M${messier}${ngc ? ` (NGC ${ngc})` : ""}${ic ? ` (IC ${ic})` : ""}.`;

    objects.push({
      id: `m${messier}`,
      name: displayName,
      type: mappedType,
      ...(magnitude !== null ? { magnitude } : {}),
      ...(magnitudeBand ? { magnitudeBand } : {}),
      description,
      ...(constellationName ? { constellation: constellationName } : {}),
      catalogIds,
      aliases: [
        `M${messier}`,
        ...(ngc ? [`NGC ${ngc}`, name] : []),
        ...(ic ? [`IC ${ic}`, name] : []),
        ...commonNames.slice(1),
      ].filter((alias) => alias && alias !== displayName),
      rightAscension,
      declination,
      ...(majorAxis !== null ? { angularWidthArcminutes: majorAxis } : {}),
      ...(minorAxis !== null ? { angularHeightArcminutes: minorAxis } : {}),
      angularSizeSource: "OpenNGC",
      dataSource: "OpenNGC",
      bestViewingAltitude: defaults.bestViewingAltitude,
      lightPollutionSensitivity: defaults.lightPollutionSensitivity,
    });
  }

  objects.sort((left, right) => left.id.localeCompare(right.id, "en", { numeric: true }));

  const names = new Set();
  for (const object of objects) {
    if (names.has(object.name)) {
      throw new Error(`Duplicate display name: ${object.name}`);
    }
    names.add(object.name);
    if (curated.some((entry) => entry.id === object.id)) {
      throw new Error(`Generated id collides with a curated id: ${object.id}`);
    }
  }

  const dataset = {
    source: {
      catalog: "OpenNGC",
      file: "NGC.csv",
      url: "https://github.com/mattiaverga/OpenNGC",
      license: "CC BY-SA 4.0",
      retrieved: "2026-12-13",
      sourceSha256: checksum,
      equinox: "J2000.0",
      scope: "All Messier objects with a supported object category",
      note:
        "Right ascension is hours, declination degrees, angular dimensions arcminutes, magnitude in the band named by magnitudeBand.",
    },
    counts: {
      imported: objects.length,
      skipped: skipped.length,
      alreadyCurated: existing.length,
    },
    skipped,
    existing,
    objects,
  };

  const out = args.out ?? resolve(ROOT, "data/deep-sky-catalog.v1.json");
  writeFileSync(out, `${JSON.stringify(dataset, null, 2)}\n`);

  console.log(
    JSON.stringify(
      {
        out,
        bytes: readFileSync(out).length,
        imported: objects.length,
        skipped,
        existing,
      },
      null,
      2,
    ),
  );
}

main();
