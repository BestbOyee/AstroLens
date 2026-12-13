/**
 * IAU constellation line patterns, imported from the Stellarium modern sky
 * culture and resolved to the merged star catalog by HIP number.
 *
 * The source publishes each constellation as one or more HIP polylines;
 * consecutive stars are connected. No connection is invented. The patterns
 * carry their own CC BY-SA 4.0 attribution in the generated file.
 */

import type { Constellation } from "@/data/stars";
import { STAR_CATALOG } from "@/lib/starCatalog";
import rawLines from "@/data/constellation-lines.v1.json";

interface ConstellationLineFile {
  source: {
    catalog: string;
    url: string;
    license: string;
    retrieved: string;
    sourceSha256: string;
    note: string;
  };
  counts: {
    constellations: number;
    lineStars: number;
  };
  constellations: {
    abbreviation: string;
    name: string;
    lines: number[][];
  }[];
}

const RAW = rawLines as unknown as ConstellationLineFile;

export const CONSTELLATION_LINE_SOURCE = RAW.source;
export const CONSTELLATION_LINE_COUNTS = RAW.counts;

/**
 * HIP → display name. A HIP that is somehow absent from the merged catalog is
 * kept as `HIP n`, matching the catalog's own fallback, rather than dropped:
 * the caller can then decide that the star is unavailable.
 */
const NAME_BY_HIP = new Map(
  STAR_CATALOG.filter((star) => star.hip !== undefined).map((star) => [
    star.hip!,
    star.name,
  ]),
);

function resolve(hip: number): string {
  return NAME_BY_HIP.get(hip) ?? `HIP ${hip}`;
}

/**
 * Flattens each constellation's polylines into the single chain shape the
 * renderer already understands. Joining two polylines repeats the previous
 * endpoint, which produces a zero-length segment instead of a false link.
 */
export const CONSTELLATIONS: readonly Constellation[] = RAW.constellations.map(
  (constellation) => {
    const stars: string[] = [];

    for (const line of constellation.lines) {
      if (stars.length > 0) stars.push(stars[stars.length - 1]);
      for (const hip of line) stars.push(resolve(hip));
    }

    return { name: constellation.name, stars };
  },
);

/** Total drawn segments, for tests and the legend. */
export const CONSTELLATION_SEGMENT_COUNT = RAW.constellations.reduce(
  (total, constellation) =>
    total +
    constellation.lines.reduce((sum, line) => sum + line.length - 1, 0),
  0,
);
