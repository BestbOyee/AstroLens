import { describe, expect, it } from "vitest";

import {
  METEOR_SHOWERS,
  buildEventCalendar,
  ratePointEvent,
  separationDegrees,
  type AstronomyEvent,
} from "@/lib/astronomyEvents";
import type { ObserverLocation } from "@/types/astronomy";

const NYC: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const START = new Date("2026-12-09T00:00:00Z");

function build(): AstronomyEvent[] {
  return buildEventCalendar(NYC, START, { months: 12 });
}

describe("meteor shower catalog", () => {
  it("has unique ids and valid geometry", () => {
    const ids = new Set(METEOR_SHOWERS.map((shower) => shower.id));

    expect(ids.size).toBe(METEOR_SHOWERS.length);
    expect(METEOR_SHOWERS.length).toBeGreaterThanOrEqual(10);

    for (const shower of METEOR_SHOWERS) {
      expect(shower.peakMonth).toBeGreaterThanOrEqual(1);
      expect(shower.peakMonth).toBeLessThanOrEqual(12);
      expect(shower.peakDay).toBeGreaterThanOrEqual(1);
      expect(shower.peakDay).toBeLessThanOrEqual(31);
      expect(shower.zhr).toBeGreaterThan(0);
      expect(shower.radiantRa).toBeGreaterThanOrEqual(0);
      expect(shower.radiantRa).toBeLessThan(24);
      expect(shower.radiantDec).toBeGreaterThanOrEqual(-90);
      expect(shower.radiantDec).toBeLessThanOrEqual(90);
      expect(shower.parent.length).toBeGreaterThan(0);
    }
  });

  it("includes the major showers", () => {
    const names = METEOR_SHOWERS.map((shower) => shower.name);

    expect(names).toContain("Perseids");
    expect(names).toContain("Geminids");
    expect(names).toContain("Quadrantids");
    expect(names).toContain("Leonids");
  });
});

describe("separationDegrees", () => {
  it("returns zero for the same position", () => {
    expect(separationDegrees(5, 20, 5, 20)).toBeCloseTo(0, 6);
  });

  it("returns 180 for opposite positions", () => {
    expect(separationDegrees(0, 0, 12, 0)).toBeCloseTo(180, 6);
  });

  it("returns 90 for a quarter turn", () => {
    expect(separationDegrees(0, 0, 6, 0)).toBeCloseTo(90, 6);
  });

  it("is symmetric", () => {
    expect(separationDegrees(3, 40, 18, -20)).toBeCloseTo(
      separationDegrees(18, -20, 3, 40),
      6,
    );
  });
});

describe("buildEventCalendar", () => {
  const events = build();

  it("returns events sorted by time", () => {
    expect(events.length).toBeGreaterThan(10);

    for (let index = 1; index < events.length; index += 1) {
      expect(events[index].time.getTime()).toBeGreaterThanOrEqual(
        events[index - 1].time.getTime(),
      );
    }
  });

  it("keeps every event inside the requested range", () => {
    const end = new Date(START.getTime() + 12 * 30.44 * 86_400_000);

    for (const event of events) {
      expect(event.time.getTime()).toBeGreaterThanOrEqual(START.getTime());
      expect(event.time.getTime()).toBeLessThanOrEqual(end.getTime());
    }
  });

  it("gives every event a title, description, and visibility summary", () => {
    for (const event of events) {
      expect(event.title.length).toBeGreaterThan(0);
      expect(event.description.length).toBeGreaterThan(0);
      expect(event.visibility.summary.length).toBeGreaterThan(0);
      expect(event.facts.length).toBeGreaterThan(0);
    }
  });

  it("includes the Geminids and Perseids peaks", () => {
    const titles = events.map((event) => event.title);

    expect(titles).toContain("Geminids peak");
    expect(titles).toContain("Perseids peak");
  });

  it("attaches a radiant and an idealized ZHR to meteor showers", () => {
    const showers = events.filter((event) => event.kind === "meteor-shower");

    expect(showers.length).toBeGreaterThanOrEqual(10);

    for (const shower of showers) {
      expect(shower.radiant).not.toBeNull();
      expect(shower.radiant!.altitude).toBeGreaterThan(0);
      expect(shower.facts.join(" ")).toContain("ZHR");
      expect(shower.description).toContain("not a local count");
    }
  });

  it("computes oppositions for the outer planets", () => {
    const oppositions = events.filter((event) => event.kind === "opposition");

    expect(oppositions.length).toBeGreaterThanOrEqual(2);

    for (const opposition of oppositions) {
      expect(opposition.skyTargetId).not.toBeNull();
      expect(opposition.facts.join(" ")).toContain("Opposition");
    }
  });

  it("finds at least one planet-planet conjunction under 5 degrees", () => {
    const conjunctions = events.filter((event) => event.kind === "conjunction");

    expect(conjunctions.length).toBeGreaterThanOrEqual(1);

    for (const conjunction of conjunctions) {
      const separation = Number(
        conjunction.facts[0].replace("Separation ", "").replace("°", ""),
      );

      expect(separation).toBeLessThan(5);
    }
  });

  it("marks solar eclipses with a filter warning", () => {
    const solar = events.filter((event) => event.kind === "solar-eclipse");

    for (const eclipse of solar) {
      expect(eclipse.safety).toContain("certified solar filter");
      expect(eclipse.visibility.summary.length).toBeGreaterThan(0);
    }
  });

  it("reports lunar eclipses with a peak altitude", () => {
    const lunar = events.filter((event) => event.kind === "lunar-eclipse");

    for (const eclipse of lunar) {
      expect(eclipse.visibility.altitude).not.toBeNull();
      expect(eclipse.facts.join(" ")).toContain("Penumbral phase");
    }
  });

  it("finds the August 2027 solar eclipse from southern Spain", () => {
    const cadiz: ObserverLocation = {
      latitude: 36.53,
      longitude: -6.29,
      elevation: 10,
    };
    const spainEvents = buildEventCalendar(cadiz, new Date("2027-01-01T00:00:00Z"), {
      months: 12,
    });
    const solar = spainEvents.filter(
      (event) => event.kind === "solar-eclipse",
    );

    expect(solar.length).toBeGreaterThanOrEqual(1);
    expect(solar[0].safety).toContain("certified solar filter");
    expect(solar[0].visibility.altitude).not.toBeNull();
  });

  it("counts a solar eclipse that is visible before sunset", () => {
    const cadiz: ObserverLocation = {
      latitude: 36.53,
      longitude: -6.29,
      elevation: 10,
    };
    const spainEvents = buildEventCalendar(cadiz, new Date("2027-01-01T00:00:00Z"), {
      months: 3,
    });
    const sunsetEclipse = spainEvents.find(
      (event) => event.kind === "solar-eclipse",
    );

    expect(sunsetEclipse).toBeDefined();
    expect(sunsetEclipse!.visibility.visible).toBe(true);
    expect(sunsetEclipse!.visibility.summary).toContain("sets during");
  });

  it("treats a blocked horizon as not visible", () => {
    const walledHorizon = {
      points: Array.from({ length: 24 }, (_, index) => ({
        azimuth: index * 15,
        altitude: 85,
      })),
    };
    const walled = buildEventCalendar(NYC, START, {
      months: 3,
      horizon: walledHorizon,
    });

    expect(walled.length).toBeGreaterThan(0);
    expect(walled.every((event) => !event.visibility.visible)).toBe(true);
  });

  it("downgrades a daylight planetary event instead of calling it good", () => {
    const daylight = ratePointEvent(30, 0, 10);
    const dark = ratePointEvent(30, 0, -20);

    expect(daylight.visible).toBe(true);
    expect(daylight.rating).toBe("poor");
    expect(dark.rating).toBe("excellent");
  });

  it("never rates a below-horizon event as visible", () => {
    for (const event of events) {
      if (event.visibility.rating === "not-visible") {
        expect(event.visibility.visible).toBe(false);
      }

      if (event.visibility.visible) {
        expect(event.visibility.rating).not.toBe("not-visible");
      }
    }
  });
});
