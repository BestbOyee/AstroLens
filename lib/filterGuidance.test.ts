import { describe, expect, it } from "vitest";

import { getFilterAdvice, suggestFilters } from "@/lib/filterGuidance";
import type { AstronomicalObject } from "@/types/astronomy";

const nebula: AstronomicalObject = {
  id: "test-nebula",
  name: "Test Nebula",
  type: "nebula",
  description: "A bright emission nebula with hydrogen and oxygen lines.",
};

const planetaryNebula: AstronomicalObject = {
  id: "test-planetary",
  name: "Test Planetary Nebula",
  type: "nebula",
  description: "A small planetary nebula around a hot central star.",
};

const galaxy: AstronomicalObject = {
  id: "test-galaxy",
  name: "Test Galaxy",
  type: "galaxy",
  magnitude: 8.4,
};

const moon: AstronomicalObject = { id: "moon", name: "Moon", type: "moon" };
const planet: AstronomicalObject = {
  id: "jupiter",
  name: "Jupiter",
  type: "planet",
  body: "Jupiter",
};

describe("filter suggestions", () => {
  it("suggests narrow-band filters for an emission nebula", () => {
    const kinds = suggestFilters(nebula).map((entry) => entry.kind);

    expect(kinds).toContain("uhc");
    expect(kinds).toContain("h-beta");
    expect(kinds).not.toContain("oiii");
  });

  it("suggests OIII for a planetary nebula and explains it", () => {
    const suggestion = suggestFilters(planetaryNebula).find(
      (entry) => entry.kind === "oiii",
    );

    expect(suggestion?.strength).toBe("strong");
    expect(suggestion?.reason).toContain("oxygen lines");
  });

  it("does not suggest a filter for a galaxy", () => {
    expect(suggestFilters(galaxy)).toEqual([]);
  });

  it("suggests a lunar filter for the Moon and colour for planets", () => {
    expect(suggestFilters(moon)[0]?.kind).toBe("lunar");
    expect(suggestFilters(planet)[0]?.kind).toBe("colour");
  });
});

describe("filter advice against owned filters", () => {
  it("matches an owned UHC filter to an emission nebula", () => {
    const advice = getFilterAdvice({
      object: nebula,
      ownedFilters: [{ name: "My UHC", kind: "uhc", use: "visual" }],
    });

    expect(advice.matches).toEqual(["My UHC"]);
    expect(advice.note).toContain("dim the whole field");
  });

  it("does not count an imaging-only filter as a visual match", () => {
    const advice = getFilterAdvice({
      object: nebula,
      ownedFilters: [{ name: "Ha 7nm", kind: "hydrogen-alpha", use: "imaging" }],
    });

    expect(advice.matches).toEqual([]);
    expect(advice.notApplicable).toEqual(["Ha 7nm"]);
    expect(advice.note).toContain("do not own a filter");
  });

  it("says a filter is not required when none is owned", () => {
    const advice = getFilterAdvice({ object: galaxy, ownedFilters: [] });

    expect(advice.suggestions).toEqual([]);
    expect(advice.matches).toEqual([]);
    expect(advice.note).toBeNull();
  });

  it("explains that filters rarely help a broadband object", () => {
    const advice = getFilterAdvice({
      object: galaxy,
      ownedFilters: [{ name: "My UHC", kind: "uhc" }],
    });

    expect(advice.matches).toEqual([]);
    expect(advice.note).toContain("rarely help");
  });
});
