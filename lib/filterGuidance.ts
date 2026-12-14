/**
 * Contextual filter guidance.
 *
 * Filter advice is object-class based and deliberately conservative: a filter
 * is suggested only where the target class is well established, and the reason
 * is always given. It never claims a filter removes light pollution or makes a
 * faint object appear.
 */

import type { FilterKind } from "@/lib/equipmentCatalog";
import type { AstronomicalObject } from "@/types/astronomy";

export interface FilterSuggestion {
  kind: FilterKind;
  /** Why this target class benefits, in one sentence. */
  reason: string;
  /** `strong` means the class is a standard use; `possible` means it may help. */
  strength: "strong" | "possible";
}

export interface OwnedFilter {
  name: string;
  kind: FilterKind | undefined;
  use?: "visual" | "imaging" | "both";
}

export interface FilterAdvice {
  suggestions: FilterSuggestion[];
  /** Owned filters that match the target class, by display name. */
  matches: string[];
  /** Owned filters that do not apply to this target, by display name. */
  notApplicable: string[];
  note: string | null;
}

function isEmissionNebula(object: AstronomicalObject): boolean {
  const text = `${object.name} ${object.description ?? ""}`.toLowerCase();

  return (
    text.includes("emission") ||
    text.includes("h ii") ||
    text.includes("hii") ||
    text.includes("planetary nebula") ||
    text.includes("supernova remnant")
  );
}

function isPlanetaryNebula(object: AstronomicalObject): boolean {
  const text = `${object.name} ${object.description ?? ""}`.toLowerCase();

  return text.includes("planetary nebula");
}

/**
 * Filter kinds that can help this object class, with their reasons.
 *
 * Emission nebulae are the only class where narrow-band filters are a standard
 * aid; everything else is marked `possible` or left out entirely.
 */
export function suggestFilters(object: AstronomicalObject): FilterSuggestion[] {
  if (object.type === "moon") {
    return [
      {
        kind: "lunar",
        reason:
          "A lunar or neutral-density filter reduces glare at high magnification; it does not add detail.",
        strength: "strong",
      },
    ];
  }

  if (object.type === "planet") {
    return [
      {
        kind: "colour",
        reason:
          "Colour filters can raise contrast in some planetary features, but the useful colour depends on the planet and the seeing.",
        strength: "possible",
      },
    ];
  }

  if (object.type === "nebula") {
    const suggestions: FilterSuggestion[] = [
      {
        kind: "uhc",
        reason:
          "UHC filters pass the brightest nebular lines and are a standard visual aid for emission nebulae.",
        strength: isEmissionNebula(object) ? "strong" : "possible",
      },
    ];

    if (isPlanetaryNebula(object)) {
      suggestions.push({
        kind: "oiii",
        reason:
          "OIII filters isolate the oxygen lines that dominate planetary nebulae and can sharpen their edge.",
        strength: "strong",
      });
    }

    if (isEmissionNebula(object)) {
      suggestions.push({
        kind: "h-beta",
        reason:
          "H-beta suits a small number of faint hydrogen nebulae; it darkens the sky strongly and is not a general-purpose filter.",
        strength: "possible",
      });
    }

    return suggestions;
  }

  // Galaxies, clusters, and stars gain little from narrow-band filters: they
  // emit across the spectrum, so a filter only removes light.
  return [];
}

/** Match the object class against the filters the observer actually owns. */
export function getFilterAdvice({
  object,
  ownedFilters,
}: {
  object: AstronomicalObject;
  ownedFilters: OwnedFilter[];
}): FilterAdvice {
  const suggestions = suggestFilters(object);
  const wanted = new Set(suggestions.map((entry) => entry.kind));
  const matches: string[] = [];
  const notApplicable: string[] = [];

  for (const filter of ownedFilters) {
    const visual = filter.use === undefined || filter.use !== "imaging";

    if (filter.kind && wanted.has(filter.kind) && visual) {
      matches.push(filter.name);
    } else {
      notApplicable.push(filter.name);
    }
  }

  let note: string | null = null;

  if (suggestions.length > 0 && matches.length === 0) {
    note =
      "You do not own a filter matched to this target; none is required to observe it.";
  } else if (matches.length > 0) {
    note =
      "Filters change contrast, not brightness: they dim the whole field, and they cannot remove light pollution from a broadband object.";
  } else if (suggestions.length === 0 && ownedFilters.length > 0) {
    note =
      "Filters rarely help this object class: its light covers the same wavelengths as the sky background.";
  }

  return { suggestions, matches, notApplicable, note };
}
