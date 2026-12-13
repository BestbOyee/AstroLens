import { IMPORTED_DEEP_SKY_OBJECTS } from "@/data/deepSkyObjects";
import type { AstronomicalObject } from "@/types/astronomy";

/**
 * Catalog of selectable objects.
 *
 * Positions for deep-sky entries are J2000 right ascension (hours) and
 * declination (degrees). Visual magnitudes and apparent dimensions are the
 * published catalog values, and `angularSizeSource` records which catalog a
 * size came from. Solar-system objects are positioned by astronomy-engine at
 * request time, so only a representative magnitude is stored.
 */
/**
 * Catalogue designations for the curated showpieces. These are published
 * identifiers (Messier/NGC) plus the IAU constellation, kept here so search
 * resolves "M31" and "NGC 224" to the existing Andromeda entry instead of a
 * duplicate record.
 */
const CURATED_CATALOG_METADATA: Record<
  string,
  { catalogIds: string[]; constellation: string }
> = {
  andromeda: { catalogIds: ["M31", "NGC 224"], constellation: "Andromeda" },
  "triangulum-galaxy": {
    catalogIds: ["M33", "NGC 598"],
    constellation: "Triangulum",
  },
  "whirlpool-galaxy": {
    catalogIds: ["M51", "NGC 5194"],
    constellation: "Canes Venatici",
  },
  "orion-nebula": { catalogIds: ["M42", "NGC 1976"], constellation: "Orion" },
  "crab-nebula": { catalogIds: ["M1", "NGC 1952"], constellation: "Taurus" },
  "lagoon-nebula": {
    catalogIds: ["M8", "NGC 6523"],
    constellation: "Sagittarius",
  },
  "dumbbell-nebula": {
    catalogIds: ["M27", "NGC 6853"],
    constellation: "Vulpecula",
  },
  "ring-nebula": { catalogIds: ["M57", "NGC 6720"], constellation: "Lyra" },
  pleiades: { catalogIds: ["M45"], constellation: "Taurus" },
  "beehive-cluster": {
    catalogIds: ["M44", "NGC 2632"],
    constellation: "Cancer",
  },
  "hercules-cluster": {
    catalogIds: ["M13", "NGC 6205"],
    constellation: "Hercules",
  },
  "omega-centauri": { catalogIds: ["NGC 5139"], constellation: "Centaurus" },
  "47-tucanae": { catalogIds: ["NGC 104"], constellation: "Tucana" },
};

const CURATED_OBJECTS: AstronomicalObject[] = [
  {
    id: "sun",
    name: "Sun",
    type: "star",
    body: "Sun",
    magnitude: -26.74,
    description: "The star at the center of our solar system.",
    bestViewingAltitude: 5,
    lightPollutionSensitivity: 0,
  },
  {
    id: "moon",
    name: "Moon",
    type: "moon",
    body: "Moon",
    magnitude: -12.7,
    description: "Earth's natural satellite.",
    bestViewingAltitude: 5,
    lightPollutionSensitivity: 0.1,
  },
  {
    id: "mercury",
    name: "Mercury",
    type: "planet",
    body: "Mercury",
    magnitude: -1,
    description: "The smallest planet, often visible near twilight.",
    bestViewingAltitude: 10,
    lightPollutionSensitivity: 0.2,
  },
  {
    id: "venus",
    name: "Venus",
    type: "planet",
    body: "Venus",
    magnitude: -4,
    description: "A bright planet commonly seen near sunrise or sunset.",
    bestViewingAltitude: 5,
    lightPollutionSensitivity: 0.1,
  },
  {
    id: "mars",
    name: "Mars",
    type: "planet",
    body: "Mars",
    magnitude: 0,
    description: "The reddish planet, whose brightness varies with its orbit.",
    bestViewingAltitude: 10,
    lightPollutionSensitivity: 0.25,
  },
  {
    id: "jupiter",
    name: "Jupiter",
    type: "planet",
    body: "Jupiter",
    magnitude: -2,
    description: "A bright gas giant with four easily observed large moons.",
    bestViewingAltitude: 5,
    lightPollutionSensitivity: 0.15,
  },
  {
    id: "saturn",
    name: "Saturn",
    type: "planet",
    body: "Saturn",
    magnitude: 1,
    description: "A gas giant famous for its ring system.",
    bestViewingAltitude: 10,
    lightPollutionSensitivity: 0.3,
  },
  {
    id: "uranus",
    name: "Uranus",
    type: "planet",
    body: "Uranus",
    magnitude: 5.7,
    description:
      "An ice giant that shows a small, pale disc. It sits near the naked-eye limit under dark skies and needs a chart to identify.",
    bestViewingAltitude: 25,
    lightPollutionSensitivity: 0.8,
  },
  {
    id: "neptune",
    name: "Neptune",
    type: "planet",
    body: "Neptune",
    magnitude: 7.8,
    description:
      "The farthest planet, a tiny blue disc that needs dark skies, a chart, and high magnification.",
    bestViewingAltitude: 25,
    lightPollutionSensitivity: 0.9,
  },
  {
    id: "andromeda",
    name: "Andromeda Galaxy",
    type: "galaxy",
    magnitude: 3.4,
    description:
      "A nearby large spiral galaxy. Its extended, diffuse light makes dark skies especially helpful.",
    bestViewingAltitude: 25,
    lightPollutionSensitivity: 1,
    rightAscension: 0.712,
    declination: 41.27,
    // Apparent dimensions from the Messier catalog (SEDS/Wikipedia); the
    // integrated magnitude and these dimensions yield a mean surface brightness.
    angularWidthArcminutes: 190,
    angularHeightArcminutes: 60,
    angularSizeSource: "Messier catalog (M31)",
  },
  {
    id: "triangulum-galaxy",
    name: "Triangulum Galaxy",
    type: "galaxy",
    magnitude: 5.7,
    description:
      "A large face-on spiral with very low surface brightness; it rewards dark skies and wide fields more than aperture.",
    bestViewingAltitude: 30,
    lightPollutionSensitivity: 1,
    rightAscension: 1.563889,
    declination: 30.660194,
    angularWidthArcminutes: 70.8,
    angularHeightArcminutes: 41.7,
    angularSizeSource: "Messier catalog (M33)",
  },
  {
    id: "whirlpool-galaxy",
    name: "Whirlpool Galaxy",
    type: "galaxy",
    magnitude: 8.4,
    description:
      "A face-on spiral interacting with a smaller companion; both cores are visible in moderate apertures under dark skies.",
    bestViewingAltitude: 30,
    lightPollutionSensitivity: 1,
    rightAscension: 13.497972,
    declination: 47.195278,
    angularWidthArcminutes: 11.2,
    angularHeightArcminutes: 6.9,
    angularSizeSource: "Messier catalog (M51)",
  },
  {
    id: "orion-nebula",
    name: "Orion Nebula",
    type: "nebula",
    magnitude: 4,
    description:
      "A bright star-forming nebula in Orion, containing the Trapezium star cluster.",
    bestViewingAltitude: 25,
    lightPollutionSensitivity: 0.9,
    rightAscension: 5.588,
    declination: -5.39,
    angularWidthArcminutes: 85,
    angularHeightArcminutes: 60,
    angularSizeSource: "Messier catalog (M42)",
  },
  {
    id: "crab-nebula",
    name: "Crab Nebula",
    type: "nebula",
    magnitude: 8.4,
    description:
      "The remnant of the supernova recorded in 1054, a small oval nebula that needs moderate magnification to show shape.",
    bestViewingAltitude: 25,
    lightPollutionSensitivity: 0.9,
    rightAscension: 5.575528,
    declination: 22.0145,
    angularWidthArcminutes: 7,
    angularHeightArcminutes: 4.8,
    angularSizeSource: "Messier catalog (M1)",
  },
  {
    id: "lagoon-nebula",
    name: "Lagoon Nebula",
    type: "nebula",
    magnitude: 4.6,
    description:
      "A bright emission nebula with an embedded star cluster, spanning well over a degree in Sagittarius.",
    bestViewingAltitude: 20,
    lightPollutionSensitivity: 0.7,
    rightAscension: 18.060278,
    declination: -24.386667,
    angularWidthArcminutes: 90,
    angularHeightArcminutes: 40,
    angularSizeSource: "Messier catalog (M8)",
  },
  {
    id: "dumbbell-nebula",
    name: "Dumbbell Nebula",
    type: "nebula",
    magnitude: 7.4,
    description:
      "A bright planetary nebula whose two-lobed shape is visible at low to moderate magnification.",
    bestViewingAltitude: 25,
    lightPollutionSensitivity: 0.8,
    rightAscension: 19.993417,
    declination: 22.721139,
    angularWidthArcminutes: 8,
    angularHeightArcminutes: 5.6,
    angularSizeSource: "Messier catalog (M27)",
  },
  {
    id: "ring-nebula",
    name: "Ring Nebula",
    type: "nebula",
    magnitude: 8.8,
    description:
      "A small planetary nebula with high surface brightness; at moderate magnification it shows a ring around a faint centre.",
    bestViewingAltitude: 25,
    lightPollutionSensitivity: 0.7,
    rightAscension: 18.893083,
    declination: 33.029167,
    angularWidthArcminutes: 3.8,
    angularHeightArcminutes: 3.8,
    angularSizeSource: "Messier catalog (M57)",
  },
  {
    id: "pleiades",
    name: "Pleiades",
    type: "cluster",
    magnitude: 1.6,
    description:
      "A prominent open star cluster also known as the Seven Sisters.",
    bestViewingAltitude: 20,
    lightPollutionSensitivity: 0.6,
    rightAscension: 3.783,
    declination: 24.12,
    angularWidthArcminutes: 110,
    angularHeightArcminutes: 110,
    angularSizeSource: "Messier catalog (M45)",
  },
  {
    id: "beehive-cluster",
    name: "Beehive Cluster",
    type: "cluster",
    magnitude: 3.7,
    description:
      "A large, bright open cluster in Cancer, resolvable in binoculars and visible to the naked eye under dark skies.",
    bestViewingAltitude: 20,
    lightPollutionSensitivity: 0.35,
    rightAscension: 8.673333,
    declination: 19.983333,
    angularWidthArcminutes: 95,
    angularHeightArcminutes: 95,
    angularSizeSource: "Messier catalog (M44)",
  },
  {
    id: "hercules-cluster",
    name: "Hercules Cluster",
    type: "cluster",
    magnitude: 5.8,
    description:
      "The finest globular cluster for northern observers, a dense ball of stars that starts to resolve in modest apertures.",
    bestViewingAltitude: 20,
    lightPollutionSensitivity: 0.5,
    rightAscension: 16.694778,
    declination: 36.459861,
    angularWidthArcminutes: 20,
    angularHeightArcminutes: 20,
    angularSizeSource: "Messier catalog (M13)",
  },
  {
    id: "omega-centauri",
    name: "Omega Centauri",
    type: "cluster",
    magnitude: 3.9,
    description:
      "The largest and brightest globular cluster in the Milky Way; a southern showpiece that clears the horizon only at low northern latitudes.",
    bestViewingAltitude: 15,
    lightPollutionSensitivity: 0.3,
    rightAscension: 13.446467,
    declination: -47.479472,
    angularWidthArcminutes: 36.3,
    angularHeightArcminutes: 36.3,
    angularSizeSource: "NGC 5139 (Wikipedia infobox)",
  },
  {
    id: "47-tucanae",
    name: "47 Tucanae",
    type: "cluster",
    magnitude: 4.1,
    description:
      "The second-brightest globular cluster, a dense southern showpiece with a brilliant, tightly packed core.",
    bestViewingAltitude: 15,
    lightPollutionSensitivity: 0.3,
    rightAscension: 0.401539,
    declination: -72.081444,
    angularWidthArcminutes: 43.8,
    angularHeightArcminutes: 43.8,
    angularSizeSource: "NGC 104 (Wikipedia infobox)",
  },
];

/**
 * The full observing catalog: curated solar-system and showpiece targets plus
 * the generated Messier catalog. Generated ids never collide with curated ones
 * (the generator excludes by position), so every id stays stable.
 */
export const astronomicalObjects: AstronomicalObject[] = [
  ...CURATED_OBJECTS.map((object) => ({
    ...object,
    ...CURATED_CATALOG_METADATA[object.id],
  })),
  ...IMPORTED_DEEP_SKY_OBJECTS,
];
