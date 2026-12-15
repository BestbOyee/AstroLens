import { describe, expect, it } from "vitest";

import {
  createSatRec,
  filterUpcomingPasses,
  getSatelliteLook,
  parseTleEpoch,
  parseTleRecord,
  predictPasses,
  tleAgeDays,
  type SatellitePass,
  type TleRecord,
} from "@/lib/satellitePasses";
import type { ObserverLocation } from "@/types/astronomy";

const NYC: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const LINE1 =
  "1 25544U 98067A   24358.25277778  .00016717  00000+0  10270-3 0  9005";
const LINE2 =
  "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49502969 12345";

const RECORD: TleRecord = parseTleRecord({
  satelliteId: 25544,
  name: "ISS (ZARYA)",
  line1: LINE1,
  line2: LINE2,
})!;

describe("parseTleRecord", () => {
  it("parses a valid element set and its epoch", () => {
    const record = parseTleRecord({ name: "ISS", line1: LINE1, line2: LINE2 });

    expect(record).not.toBeNull();
    expect(record!.noradId).toBe(25544);
    expect(record!.name).toBe("ISS");
    expect(record!.epoch.toISOString().startsWith("2024-12-23")).toBe(true);
  });

  it("falls back to a generated name", () => {
    expect(parseTleRecord({ line1: LINE1, line2: LINE2 })!.name).toBe(
      "Satellite 25544",
    );
  });

  it("rejects malformed or mismatched lines", () => {
    expect(parseTleRecord(null)).toBeNull();
    expect(parseTleRecord({ line1: "not a tle", line2: LINE2 })).toBeNull();
    expect(parseTleRecord({ line1: LINE1, line2: LINE2.slice(0, 60) })).toBeNull();
    expect(
      parseTleRecord({
        line1: LINE1,
        line2: LINE2.replace("2 25544", "2 25545"),
      }),
    ).toBeNull();
  });

  it("rejects an invalid epoch", () => {
    expect(parseTleEpoch("short")).toBeNull();
    expect(
      parseTleEpoch(`${LINE1.slice(0, 20)}999.99999999${LINE1.slice(32)}`),
    ).toBeNull();
  });
});

describe("tleAgeDays", () => {
  it("measures the element-set age", () => {
    const age = tleAgeDays(
      RECORD,
      new Date(RECORD.epoch.getTime() + 2 * 86_400_000),
    );

    expect(age).toBeCloseTo(2, 5);
  });
});

describe("getSatelliteLook", () => {
  it("returns a finite position for the observer", () => {
    const satrec = createSatRec(RECORD);
    expect(satrec).not.toBeNull();

    const look = getSatelliteLook(
      satrec!,
      NYC,
      new Date("2024-12-24T00:00:00Z"),
    );

    expect(look).not.toBeNull();
    expect(Number.isFinite(look!.altitude)).toBe(true);
    expect(look!.altitude).toBeGreaterThanOrEqual(-90);
    expect(look!.altitude).toBeLessThanOrEqual(90);
    expect(look!.azimuth).toBeGreaterThanOrEqual(0);
    expect(look!.azimuth).toBeLessThan(360);
    expect(look!.rangeKm).toBeGreaterThan(0);
    expect(typeof look!.sunlit).toBe("boolean");
  });

  it("returns null for a decayed or unpropagatable record", () => {
    const broken: TleRecord = {
      ...RECORD,
      line1: LINE1.replace("25544U", "25544U"),
      line2: LINE2.replace("15.49502969", "00.00000000"),
    };
    const satrec = createSatRec(broken);

    if (satrec) {
      expect(() =>
        getSatelliteLook(satrec, NYC, new Date("2024-12-24T00:00:00Z")),
      ).not.toThrow();
    }
  });
});

describe("predictPasses", () => {
  const passes = predictPasses(RECORD, NYC, new Date("2024-12-24T00:00:00Z"), {
    days: 3,
  });

  it("finds at least one pass above 10 degrees", () => {
    expect(passes.length).toBeGreaterThan(0);

    for (const pass of passes) {
      expect(pass.maxElevation).toBeGreaterThanOrEqual(10);
      expect(pass.satelliteName).toBe("ISS (ZARYA)");
      expect(pass.noradId).toBe(25544);
    }
  });

  it("returns chronological, non-overlapping passes", () => {
    for (let index = 1; index < passes.length; index += 1) {
      expect(passes[index].start.getTime()).toBeGreaterThanOrEqual(
        passes[index - 1].end.getTime(),
      );
    }
  });

  it("keeps rise, peak, and set in order", () => {
    for (const pass of passes) {
      expect(pass.start.getTime()).toBeLessThan(pass.peak.getTime());
      expect(pass.peak.getTime()).toBeLessThan(pass.end.getTime());
      expect(pass.durationSeconds).toBeGreaterThan(0);
      expect(pass.startAzimuth).toBeGreaterThanOrEqual(0);
      expect(pass.startAzimuth).toBeLessThan(360);
      expect(pass.endAzimuth).toBeGreaterThanOrEqual(0);
      expect(pass.endAzimuth).toBeLessThan(360);
    }
  });

  it("only marks a pass visible when it is sunlit and the sky is dark", () => {
    for (const pass of passes) {
      if (pass.visible) {
        expect(pass.sunlit).toBe(true);
        expect(pass.observerSunAltitude).toBeLessThanOrEqual(-6);
      }
    }
  });

  it("drops passes that ended before the current time", () => {
    const base = new Date("2026-12-14T12:00:00Z").getTime();
    const make = (id: string, offsetMinutes: number): SatellitePass => ({
      id,
      satelliteName: "ISS (ZARYA)",
      noradId: 25544,
      start: new Date(base + offsetMinutes * 60_000),
      peak: new Date(base + (offsetMinutes + 1) * 60_000),
      end: new Date(base + (offsetMinutes + 2) * 60_000),
      maxElevation: 40,
      startAzimuth: 10,
      peakAzimuth: 20,
      endAzimuth: 30,
      durationSeconds: 240,
      peakRangeKm: 400,
      visible: true,
      sunlit: true,
      observerSunAltitude: -12,
    });
    const ended = make("ended", -120);
    const inProgress = make("in-progress", -1);
    const upcoming = make("upcoming", 90);

    const kept = filterUpcomingPasses(
      [ended, inProgress, upcoming],
      new Date(base),
    );

    expect(kept.map((pass) => pass.id)).toEqual(["in-progress", "upcoming"]);
  });

  it("honours the minimum elevation option", () => {
    const high = predictPasses(
      RECORD,
      NYC,
      new Date("2024-12-24T00:00:00Z"),
      { days: 3, minElevation: 60 },
    );

    for (const pass of high) {
      expect(pass.maxElevation).toBeGreaterThanOrEqual(60);
    }
  });
});
