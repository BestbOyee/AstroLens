/**
 * A small naked-eye star catalog used by both the 2D chart and the 3D dome.
 *
 * Right ascension is in hours and declination is in degrees (J2000). Visual
 * magnitudes are approximate. Constellation entries are ordered chains of
 * star names; a chain is drawn as consecutive segments, so repeat a star name
 * to close a loop.
 */

export interface CatalogStar {
  name: string;
  rightAscension: number; // Hours, from 0 to 24
  declination: number; // Degrees, from -90 to +90
  magnitude: number;
}

export interface Constellation {
  name: string;
  stars: readonly string[];
}

export const CATALOG_STARS: readonly CatalogStar[] = [
  { name: "Polaris", rightAscension: 2.5303, declination: 89.2641, magnitude: 1.98 },
  { name: "Dubhe", rightAscension: 11.0621, declination: 61.751, magnitude: 1.79 },
  { name: "Merak", rightAscension: 11.0307, declination: 56.3824, magnitude: 2.37 },
  { name: "Phecda", rightAscension: 11.8972, declination: 53.6948, magnitude: 2.44 },
  { name: "Megrez", rightAscension: 12.2571, declination: 57.0326, magnitude: 3.31 },
  { name: "Alioth", rightAscension: 12.9005, declination: 55.9598, magnitude: 1.77 },
  { name: "Mizar", rightAscension: 13.3987, declination: 54.9254, magnitude: 2.23 },
  { name: "Alkaid", rightAscension: 13.7923, declination: 49.3133, magnitude: 1.86 },
  { name: "Vega", rightAscension: 18.6156, declination: 38.7837, magnitude: 0.03 },
  { name: "Deneb", rightAscension: 20.6905, declination: 45.2803, magnitude: 1.25 },
  { name: "Albireo", rightAscension: 19.512, declination: 27.9597, magnitude: 3.1 },
  { name: "Altair", rightAscension: 19.8464, declination: 8.8683, magnitude: 0.77 },
  { name: "Caph", rightAscension: 0.1529, declination: 59.1498, magnitude: 2.27 },
  { name: "Schedar", rightAscension: 0.6751, declination: 56.5373, magnitude: 2.24 },
  { name: "Navi", rightAscension: 0.9451, declination: 60.7167, magnitude: 2.47 },
  { name: "Ruchbah", rightAscension: 1.4303, declination: 60.2353, magnitude: 2.68 },
  { name: "Segin", rightAscension: 1.9066, declination: 63.67, magnitude: 3.37 },
  { name: "Betelgeuse", rightAscension: 5.9195, declination: 7.4071, magnitude: 0.5 },
  { name: "Bellatrix", rightAscension: 5.4189, declination: 6.3497, magnitude: 1.64 },
  { name: "Alnitak", rightAscension: 5.6793, declination: -1.9426, magnitude: 1.77 },
  { name: "Alnilam", rightAscension: 5.6036, declination: -1.2019, magnitude: 1.69 },
  { name: "Mintaka", rightAscension: 5.5334, declination: -0.2991, magnitude: 2.23 },
  { name: "Rigel", rightAscension: 5.2423, declination: -8.2016, magnitude: 0.13 },
  { name: "Saiph", rightAscension: 5.7959, declination: -9.6696, magnitude: 2.07 },
];

export const CONSTELLATIONS: readonly Constellation[] = [
  {
    name: "Ursa Major",
    stars: [
      "Dubhe",
      "Merak",
      "Phecda",
      "Megrez",
      "Alioth",
      "Mizar",
      "Alkaid",
    ],
  },
  {
    name: "Cassiopeia",
    stars: ["Caph", "Schedar", "Navi", "Ruchbah", "Segin"],
  },
  {
    name: "Orion",
    stars: [
      "Betelgeuse",
      "Bellatrix",
      "Mintaka",
      "Alnilam",
      "Alnitak",
      "Saiph",
      "Rigel",
      "Mintaka",
    ],
  },
  {
    name: "Summer Triangle",
    stars: ["Vega", "Deneb", "Altair", "Vega"],
  },
];
