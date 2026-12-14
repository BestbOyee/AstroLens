import * as Astronomy from "astronomy-engine";
import { describe, expect, it } from "vitest";

import {
  addManualSessionTarget,
  buildSessionPlanInputs,
  createObservingSession,
  defaultSessionStart,
  describePlanChanges,
  filterObjectsForObjectives,
  mergeSessionTargets,
  parseSessionStore,
  serializeSessionStore,
  sessionCounts,
  sessionEndFromForm,
  sessionObjectiveMatches,
  sessionStartFromForm,
  sessionTargetsFromPlan,
  updateSessionTarget,
  type ObservingSession,
  type SessionEquipmentSnapshot,
  type SessionPlanInputs,
  type SessionTargetRecord,
} from "@/lib/observingSession";
import { buildSessionPlan } from "@/lib/sessionPlanner";
import type {
  AstronomicalObject,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

const LOCATION: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const EMPTY_HORIZON: HorizonProfile = { points: [] };

const CLEAR_WEATHER = {
  cloudCover: 0,
  relativeHumidity: 50,
  windSpeedKmh: 5,
  temperatureC: 10,
  visibilityKm: 30,
};

const START = new Date("2026-01-15T03:00:00Z");
const END = new Date("2026-01-15T09:00:00Z");

const EQUIPMENT: SessionEquipmentSnapshot = {
  telescopeId: "dobsonian-8",
  eyepieceId: "eyepiece-25",
  gearConfigurationId: null,
  label: "8-inch Dobsonian · 25 mm",
  generalAssumptions: false,
};

function target(
  objectId: string,
  overrides: Partial<SessionTargetRecord> = {},
): SessionTargetRecord {
  return {
    objectId,
    objectName: objectId,
    objectType: "galaxy",
    plannedStart: START.toISOString(),
    plannedEnd: new Date(START.getTime() + 30 * 60_000).toISOString(),
    score: 60,
    rating: "good",
    reason: "Test reason.",
    status: "planned",
    manual: false,
    notes: "",
    updatedAt: START.toISOString(),
    ...overrides,
  };
}

function session(overrides: Partial<ObservingSession> = {}): ObservingSession {
  const base = createObservingSession({
    id: "session-1",
    now: START,
    start: START,
    end: END,
    location: LOCATION,
    bortleClass: 5,
    equipment: EQUIPMENT,
    objectives: ["any"],
    minAltitude: 15,
    horizonPointCount: 0,
    horizonCoverage: "none",
    targets: [target("andromeda"), target("jupiter")],
    conditions: {
      cloudCover: 10,
      moonIllumination: 0.4,
      sunPhase: "night",
    },
    planInputs: buildSessionPlanInputs({
      start: START,
      end: END,
      location: LOCATION,
      bortleClass: 5,
      telescopeId: EQUIPMENT.telescopeId,
      eyepieceId: EQUIPMENT.eyepieceId,
      gearConfigurationId: null,
      horizon: EMPTY_HORIZON,
      minAltitude: 15,
      objectives: ["any"],
      cloudCover: 10,
    }),
  });

  return { ...base, ...overrides };
}

describe("session defaults", () => {
  it("starts at the next half hour during the evening", () => {
    const start = defaultSessionStart(new Date(2026, 0, 15, 21, 10));

    expect(start.getHours()).toBe(21);
    expect(start.getMinutes()).toBe(30);
    expect(start.getDate()).toBe(15);
  });

  it("uses 20:00 today before the evening and tomorrow after 23:00", () => {
    const early = defaultSessionStart(new Date(2026, 0, 15, 17, 10));
    const late = defaultSessionStart(new Date(2026, 0, 15, 23, 30));

    expect(early.getHours()).toBe(20);
    expect(early.getDate()).toBe(15);
    expect(late.getHours()).toBe(20);
    expect(late.getDate()).toBe(16);
  });
});

describe("objectives", () => {
  const objects: AstronomicalObject[] = [
    { id: "galaxy", name: "Galaxy", type: "galaxy" },
    { id: "planet", name: "Planet", type: "planet" },
    { id: "moon", name: "Moon", type: "moon" },
    { id: "star", name: "Star", type: "star" },
  ];

  it("matches categories without treating stars as deep sky", () => {
    expect(sessionObjectiveMatches(objects[0], ["deep-sky"])).toBe(true);
    expect(sessionObjectiveMatches(objects[1], ["deep-sky"])).toBe(false);
    expect(sessionObjectiveMatches(objects[3], ["deep-sky"])).toBe(false);
    expect(sessionObjectiveMatches(objects[1], ["planets"])).toBe(true);
    expect(sessionObjectiveMatches(objects[2], ["moon"])).toBe(true);
  });

  it("keeps every object for the any objective", () => {
    expect(filterObjectsForObjectives(objects, ["any"])).toHaveLength(4);
    expect(filterObjectsForObjectives(objects, ["deep-sky"])).toHaveLength(1);
    expect(
      filterObjectsForObjectives(objects, ["planets", "moon"]).map(
        (object) => object.id,
      ),
    ).toEqual(["planet", "moon"]);
  });
});

describe("session form times", () => {
  it("parses a local date and time into a start and end", () => {
    const start = sessionStartFromForm({ date: "2026-01-15", startTime: "21:30" });
    const end = sessionEndFromForm({
      date: "2026-01-15",
      startTime: "21:30",
      durationHours: 4,
    });

    expect(start).not.toBeNull();
    expect(start!.getHours()).toBe(21);
    expect(start!.getMinutes()).toBe(30);
    expect(end!.getTime() - start!.getTime()).toBe(4 * 3_600_000);
  });

  it("rejects malformed or impossible times", () => {
    expect(
      sessionStartFromForm({ date: "2026-02-31", startTime: "20:00" }),
    ).toBeNull();
    expect(
      sessionStartFromForm({ date: "2026-01-15", startTime: "25:00" }),
    ).toBeNull();
    expect(
      sessionStartFromForm({ date: "not-a-date", startTime: "20:00" }),
    ).toBeNull();
  });
});

describe("session schedule integration", () => {
  it("does not schedule a target behind the measured horizon", () => {
    const circumpolar: AstronomicalObject = {
      id: "test-circumpolar",
      name: "Test Circumpolar",
      type: "star",
      rightAscension: 6,
      declination: 89.9,
    };
    const walled: HorizonProfile = {
      points: [0, 90, 180, 270].map((azimuth) => ({ azimuth, altitude: 90 })),
    };
    const open = buildSessionPlan(
      [circumpolar],
      LOCATION,
      EMPTY_HORIZON,
      START,
      END,
      4,
      { weather: CLEAR_WEATHER },
    );
    const blocked = buildSessionPlan(
      [circumpolar],
      LOCATION,
      walled,
      START,
      END,
      4,
      { weather: CLEAR_WEATHER },
    );

    expect(open.entries.length).toBeGreaterThan(0);
    expect(blocked.entries).toHaveLength(0);
    expect(blocked.targets[0].window).toBeNull();
  });
});

describe("session records", () => {
  it("creates a planned session with copied target names", () => {
    const record = session();

    expect(record.version).toBe(1);
    expect(record.status).toBe("planned");
    expect(record.date).toBe("2026-01-14");
    expect(record.targets).toHaveLength(2);
    expect(record.targets[0].objectName).toBe("andromeda");
  });

  it("counts results without counting planned targets as observed", () => {
    const record = session({
      targets: [
        target("andromeda", { status: "observed" }),
        target("jupiter", { status: "skipped" }),
        target("moon", { status: "unsuccessful" }),
        target("m42", { status: "saved" }),
        target("m31", { status: "planned" }),
      ],
    });
    const counts = sessionCounts(record);

    expect(counts.total).toBe(5);
    expect(counts.observed).toBe(1);
    expect(counts.skipped).toBe(1);
    expect(counts.unsuccessful).toBe(1);
    expect(counts.saved).toBe(1);
    expect(counts.planned).toBe(1);
    expect(counts.finished).toBe(3);
  });

  it("updates a status and notes without touching other targets", () => {
    const record = session();
    const updated = updateSessionTarget(
      record,
      "andromeda",
      { status: "observed", notes: "  Clear view  " },
      new Date("2026-01-15T04:00:00Z"),
    );

    expect(updated.targets[0].status).toBe("observed");
    expect(updated.targets[0].notes).toBe("  Clear view  ");
    expect(updated.targets[1].status).toBe("planned");
    expect(updated.updatedAt).toBe("2026-01-15T04:00:00.000Z");
  });

  it("adds a manual target once and keeps it sorted", () => {
    const record = session();
    const added = addManualSessionTarget(
      record,
      { id: "moon", name: "Moon", type: "moon" },
      new Date(START.getTime() + 15 * 60_000),
      new Date(START.getTime() + 45 * 60_000),
      START,
    );
    const duplicate = addManualSessionTarget(
      added,
      { id: "moon", name: "Moon", type: "moon" },
      START,
      END,
      START,
    );

    expect(added.targets).toHaveLength(3);
    expect(added.targets.map((entry) => entry.objectId)).toEqual([
      "andromeda",
      "jupiter",
      "moon",
    ]);
    expect(added.targets[2].manual).toBe(true);
    expect(duplicate.targets).toHaveLength(3);
  });
});

describe("schedule merging", () => {
  it("keeps results and manual flags when the plan is rebuilt", () => {
    const existing = [
      target("andromeda", { status: "observed", notes: "Seen" }),
      target("moon", { manual: true, status: "planned" }),
    ];
    const planned = [
      target("andromeda", { score: 80, reason: "New reason" }),
      target("jupiter"),
    ];
    const merged = mergeSessionTargets(existing, planned);

    expect(merged.map((record) => record.objectId)).toEqual([
      "andromeda",
      "jupiter",
      "moon",
    ]);
    expect(merged[0].status).toBe("observed");
    expect(merged[0].notes).toBe("Seen");
    expect(merged[0].score).toBe(80);
    expect(merged[2].manual).toBe(true);
  });

  it("drops a planned target that left the schedule but keeps a result", () => {
    const existing = [
      target("andromeda", { status: "planned" }),
      target("jupiter", { status: "unsuccessful" }),
    ];
    const merged = mergeSessionTargets(existing, [target("moon")]);

    expect(merged.map((record) => record.objectId)).toEqual([
      "moon",
      "jupiter",
    ]);
  });

  it("builds records from the generated schedule", () => {
    const plan = buildSessionPlan(
      [
        {
          id: "test-circumpolar",
          name: "Test Circumpolar",
          type: "star",
          rightAscension: 6,
          declination: 89.9,
        },
      ],
      LOCATION,
      EMPTY_HORIZON,
      START,
      END,
      4,
      { weather: CLEAR_WEATHER },
    );
    const records = sessionTargetsFromPlan(plan, START);

    expect(records).toHaveLength(1);
    expect(records[0].status).toBe("planned");
    expect(records[0].manual).toBe(false);
    expect(records[0].plannedStart).toBe(plan.entries[0].start.toISOString());
  });
});

describe("plan change explanations", () => {
  const base: SessionPlanInputs = {
    start: START.toISOString(),
    end: END.toISOString(),
    latitude: LOCATION.latitude,
    longitude: LOCATION.longitude,
    bortleClass: 5,
    telescopeId: "dobsonian-8",
    eyepieceId: "eyepiece-25",
    gearConfigurationId: null,
    horizonPointCount: 0,
    minAltitude: 15,
    objectives: ["any"],
    cloudCover: 10,
  };

  it("reports no change for identical inputs", () => {
    expect(describePlanChanges(base, { ...base })).toEqual([]);
  });

  it("names each meaningful change", () => {
    const reasons = describePlanChanges(base, {
      ...base,
      start: new Date(START.getTime() + 3_600_000).toISOString(),
      latitude: 51.5,
      bortleClass: 7,
      telescopeId: null,
      horizonPointCount: 24,
      minAltitude: 20,
      objectives: ["deep-sky"],
      cloudCover: 80,
    });

    expect(reasons).toContain("The session time changed.");
    expect(reasons).toContain("The observing location changed.");
    expect(reasons).toContain("The Bortle class changed from 5 to 7.");
    expect(reasons).toContain("The equipment changed.");
    expect(reasons).toContain("The horizon profile changed.");
    expect(reasons).toContain("The minimum altitude changed from 15° to 20°.");
    expect(reasons).toContain("The observing objectives changed.");
    expect(reasons).toContain("Cloud cover changed from 10% to 80%.");
  });

  it("treats missing cloud data as a change, not as zero", () => {
    expect(
      describePlanChanges(base, { ...base, cloudCover: null }),
    ).toContain("Cloud-cover data changed.");
  });
});

describe("session storage", () => {
  const known = new Set(["andromeda", "jupiter", "moon"]);

  it("round-trips a versioned store", () => {
    const record = session();
    const parsed = parseSessionStore(
      JSON.parse(serializeSessionStore([record])),
      known,
    );

    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe(record.id);
    expect(parsed[0].targets).toHaveLength(2);
    expect(parsed[0].planInputs?.cloudCover).toBe(10);
  });

  it("drops unknown object ids instead of showing broken rows", () => {
    const record = session({
      targets: [target("andromeda"), target("not-in-catalog")],
    });
    const parsed = parseSessionStore(
      JSON.parse(serializeSessionStore([record])),
      known,
    );

    expect(parsed[0].targets.map((entry) => entry.objectId)).toEqual([
      "andromeda",
    ]);
  });

  it("rejects an unknown version and malformed sessions", () => {
    expect(
      parseSessionStore({ version: 99, sessions: [session()] }, known),
    ).toEqual([]);
    expect(
      parseSessionStore(
        {
          version: 1,
          sessions: [
            { id: "bad", start: "not-a-date", end: "also-bad" },
            session(),
          ],
        },
        known,
      ),
    ).toHaveLength(1);
  });

  it("accepts a legacy bare array and removes duplicate ids", () => {
    const record = session();
    const parsed = parseSessionStore([record, record], known);

    expect(parsed).toHaveLength(1);
  });

  it("caps the stored history", () => {
    const many = Array.from({ length: 60 }, (_, index) =>
      session({ id: `session-${index}` }),
    );
    const parsed = parseSessionStore(
      JSON.parse(serializeSessionStore(many)),
      known,
    );

    expect(parsed).toHaveLength(50);
  });
});

describe("independent astronomical validation", () => {
  const observer = new Astronomy.Observer(
    LOCATION.latitude,
    LOCATION.longitude,
    LOCATION.elevation ?? 0,
  );

  function planFor(ra: number, dec: number) {
    const object: AstronomicalObject = {
      id: `star-${ra}-${dec}`,
      name: "Reference star",
      type: "star",
      rightAscension: ra,
      declination: dec,
    };

    return buildSessionPlan(
      [object],
      LOCATION,
      EMPTY_HORIZON,
      START,
      END,
      4,
      { weather: CLEAR_WEATHER, minAltitude: 0 },
    );
  }

  it("matches an independent rise time within the sampling step", () => {
    Astronomy.DefineStar(Astronomy.Body.Star1, 12, 0, 10);
    const reference = Astronomy.SearchRiseSet(
      Astronomy.Body.Star1,
      observer,
      +1,
      START,
      1,
    );
    const plan = planFor(12, 0);
    const first = plan.targets[0].firstAboveHorizon;

    expect(reference).not.toBeNull();
    expect(first).not.toBeNull();
    expect(
      Math.abs(first!.getTime() - reference!.date.getTime()),
    ).toBeLessThanOrEqual(10 * 60_000);
  });

  it("matches an independent transit time within the sampling step", () => {
    Astronomy.DefineStar(Astronomy.Body.Star1, 9, 20, 10);
    const reference = Astronomy.SearchHourAngle(
      Astronomy.Body.Star1,
      observer,
      0,
      START,
      1,
    );
    const plan = planFor(9, 20);
    const peak = plan.targets[0].peakTime;

    expect(peak).not.toBeNull();
    expect(
      Math.abs(peak!.getTime() - reference.time.date.getTime()),
    ).toBeLessThanOrEqual(10 * 60_000);
  });

  it("matches an independent set time within the sampling step", () => {
    Astronomy.DefineStar(Astronomy.Body.Star1, 1, 40, 10);
    const reference = Astronomy.SearchRiseSet(
      Astronomy.Body.Star1,
      observer,
      -1,
      START,
      1,
    );
    const plan = planFor(1, 40);
    const last = plan.targets[0].lastAboveHorizon;

    expect(reference).not.toBeNull();
    expect(last).not.toBeNull();
    expect(
      Math.abs(last!.getTime() - reference!.date.getTime()),
    ).toBeLessThanOrEqual(10 * 60_000);
  });
});
