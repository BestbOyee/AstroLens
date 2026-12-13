/**
 * Curated bright-star overlay for the merged catalog (`lib/starCatalog.ts`).
 *
 * These IAU positions and proper names stay authoritative for named stars;
 * HYG supplies the fainter stars and the designations/photometry of these
 * entries. Constellation line patterns now live in `lib/constellationLines.ts`
 * and resolve to this catalog by HIP.
 *
 * Right ascension is in hours and declination is in degrees (J2000). Visual
 * magnitudes are V-band. Names, positions, and magnitudes come from the IAU
 * Catalog of Star Names (IAU-CSN, WGSN, 2022-04-04 edition), except Navi
 * (gamma Cassiopeiae), which has no IAU proper name and keeps its Hipparcos
 * J2000 position and mean V magnitude. No value is interpolated or invented.
 *
 * The set contains the IAU-named stars with V <= 3.0, plus four stars already
 * used by the constellation chains: Megrez, Segin, Albireo, and Navi. Toliman
 * (alpha Centauri B) is omitted because it lies 4 arcseconds from Rigil
 * Kentaurus and would render as a duplicate point.
 *
 */

export interface CatalogStar {
  /** Display name: proper name, else Bayer/Flamsteed designation, else HIP. */
  name: string;
  rightAscension: number; // Hours, from 0 to 24, J2000
  declination: number; // Degrees, from -90 to +90, J2000
  magnitude: number; // Visual magnitude
  /** Present only when the star has a proper name, so labels stay readable. */
  properName?: string;
  hip?: number;
  /** Full Bayer designation, e.g. "Alpha Lyrae". */
  bayer?: string;
  /** Full Flamsteed designation, e.g. "3 Lyrae". */
  flamsteed?: string;
  /** IAU constellation abbreviation, e.g. "Lyr". */
  constellation?: string;
  constellationName?: string;
  spectralType?: string;
  colorIndex?: number;
  distancePc?: number;
  properMotionRaMasPerYear?: number;
  properMotionDecMasPerYear?: number;
  /** Alternative names resolve to this same record; never duplicate a star. */
  aliases?: readonly string[];
  /** Derived at catalog load: normalized display name for search ranking. */
  searchName?: string;
  /** Derived at catalog load: normalized names, designations, HIP, constellation. */
  searchText?: string;
}

export interface Constellation {
  name: string;
  stars: readonly string[];
}

export const CATALOG_STARS: readonly CatalogStar[] = [
  { name: "Sirius", rightAscension: 6.752477, declination: -16.716116, magnitude: -1.45 },
  { name: "Canopus", rightAscension: 6.399197, declination: -52.695661, magnitude: -0.62 },
  { name: "Arcturus", rightAscension: 14.26102, declination: 19.182409, magnitude: -0.05 },
  { name: "Rigil Kentaurus", rightAscension: 14.660138, declination: -60.833975, magnitude: -0.01 },
  { name: "Vega", rightAscension: 18.615649, declination: 38.783689, magnitude: 0.03 },
  { name: "Capella", rightAscension: 5.278155, declination: 45.997991, magnitude: 0.08 },
  { name: "Rigel", rightAscension: 5.242298, declination: -8.201638, magnitude: 0.18 },
  { name: "Procyon", rightAscension: 7.655033, declination: 5.224993, magnitude: 0.40 },
  { name: "Achernar", rightAscension: 1.628568, declination: -57.236753, magnitude: 0.45 },
  { name: "Betelgeuse", rightAscension: 5.919529, declination: 7.407064, magnitude: 0.45 },
  { name: "Hadar", rightAscension: 14.063724, declination: -60.373035, magnitude: 0.61 },
  { name: "Altair", rightAscension: 19.846388, declination: 8.868321, magnitude: 0.76 },
  { name: "Aldebaran", rightAscension: 4.598678, declination: 16.509302, magnitude: 0.87 },
  { name: "Spica", rightAscension: 13.419883, declination: -11.161319, magnitude: 0.98 },
  { name: "Antares", rightAscension: 16.490128, declination: -26.432003, magnitude: 1.06 },
  { name: "Pollux", rightAscension: 7.755264, declination: 28.026199, magnitude: 1.16 },
  { name: "Fomalhaut", rightAscension: 22.960846, declination: -29.622237, magnitude: 1.17 },
  { name: "Mimosa", rightAscension: 12.795351, declination: -59.688764, magnitude: 1.25 },
  { name: "Deneb", rightAscension: 20.690532, declination: 45.280339, magnitude: 1.25 },
  { name: "Acrux", rightAscension: 12.443304, declination: -63.099093, magnitude: 1.33 },
  { name: "Regulus", rightAscension: 10.139531, declination: 11.967209, magnitude: 1.36 },
  { name: "Adhara", rightAscension: 6.977097, declination: -28.972086, magnitude: 1.50 },
  { name: "Gacrux", rightAscension: 12.519433, declination: -57.113213, magnitude: 1.59 },
  { name: "Bellatrix", rightAscension: 5.418851, declination: 6.349703, magnitude: 1.64 },
  { name: "Elnath", rightAscension: 5.438198, declination: 28.607452, magnitude: 1.65 },
  { name: "Miaplacidus", rightAscension: 9.219994, declination: -69.717208, magnitude: 1.67 },
  { name: "Alnilam", rightAscension: 5.603559, declination: -1.201919, magnitude: 1.69 },
  { name: "Alnair", rightAscension: 22.137218, declination: -46.960974, magnitude: 1.73 },
  { name: "Alnitak", rightAscension: 5.679313, declination: -1.942574, magnitude: 1.74 },
  { name: "Alioth", rightAscension: 12.900486, declination: 55.959823, magnitude: 1.76 },
  { name: "Mirfak", rightAscension: 3.405381, declination: 49.861179, magnitude: 1.79 },
  { name: "Kaus Australis", rightAscension: 18.402866, declination: -34.384616, magnitude: 1.79 },
  { name: "Dubhe", rightAscension: 11.062131, declination: 61.751035, magnitude: 1.81 },
  { name: "Wezen", rightAscension: 7.139857, declination: -26.3932, magnitude: 1.83 },
  { name: "Alkaid", rightAscension: 13.792344, declination: 49.313267, magnitude: 1.85 },
  { name: "Avior", rightAscension: 8.375232, declination: -59.509484, magnitude: 1.86 },
  { name: "Sargas", rightAscension: 17.621981, declination: -42.997824, magnitude: 1.86 },
  { name: "Menkalinan", rightAscension: 5.992145, declination: 44.947433, magnitude: 1.90 },
  { name: "Atria", rightAscension: 16.811082, declination: -69.027712, magnitude: 1.91 },
  { name: "Alhena", rightAscension: 6.628531, declination: 16.39928, magnitude: 1.93 },
  { name: "Peacock", rightAscension: 20.42746, declination: -56.73509, magnitude: 1.94 },
  { name: "Mirzam", rightAscension: 6.378329, declination: -17.955919, magnitude: 1.98 },
  { name: "Castor", rightAscension: 7.576629, declination: 31.888276, magnitude: 1.98 },
  { name: "Alsephina", rightAscension: 8.745063, declination: -54.708819, magnitude: 1.99 },
  { name: "Alphard", rightAscension: 9.45979, declination: -8.658602, magnitude: 1.99 },
  { name: "Hamal", rightAscension: 2.119557, declination: 23.462418, magnitude: 2.01 },
  { name: "Diphda", rightAscension: 0.726492, declination: -17.986606, magnitude: 2.04 },
  { name: "Nunki", rightAscension: 18.921091, declination: -26.296724, magnitude: 2.05 },
  { name: "Menkent", rightAscension: 14.111374, declination: -36.369958, magnitude: 2.06 },
  { name: "Alpheratz", rightAscension: 0.139794, declination: 29.090431, magnitude: 2.07 },
  { name: "Mirach", rightAscension: 1.162201, declination: 35.620557, magnitude: 2.07 },
  { name: "Saiph", rightAscension: 5.795941, declination: -9.669605, magnitude: 2.07 },
  { name: "Kochab", rightAscension: 14.84509, declination: 74.155504, magnitude: 2.07 },
  { name: "Shaula", rightAscension: 17.560144, declination: -37.103824, magnitude: 2.08 },
  { name: "Rasalhague", rightAscension: 17.582242, declination: 12.560035, magnitude: 2.08 },
  { name: "Algol", rightAscension: 3.136148, declination: 40.955648, magnitude: 2.09 },
  { name: "Almach", rightAscension: 2.064987, declination: 42.329725, magnitude: 2.10 },
  { name: "Tiaki", rightAscension: 22.711125, declination: -46.884576, magnitude: 2.12 },
  { name: "Polaris", rightAscension: 2.530304, declination: 89.264109, magnitude: 2.13 },
  { name: "Denebola", rightAscension: 11.817661, declination: 14.572058, magnitude: 2.14 },
  { name: "Naos", rightAscension: 8.059735, declination: -40.003148, magnitude: 2.21 },
  { name: "Aspidiske", rightAscension: 9.284835, declination: -59.275232, magnitude: 2.21 },
  { name: "Alphecca", rightAscension: 15.57813, declination: 26.714693, magnitude: 2.22 },
  { name: "Suhail", rightAscension: 9.133266, declination: -43.432589, magnitude: 2.23 },
  { name: "Mizar", rightAscension: 13.398762, declination: 54.925362, magnitude: 2.23 },
  { name: "Sadr", rightAscension: 20.370473, declination: 40.256679, magnitude: 2.23 },
  { name: "Schedar", rightAscension: 0.675123, declination: 56.537331, magnitude: 2.24 },
  { name: "Eltanin", rightAscension: 17.943436, declination: 51.488896, magnitude: 2.24 },
  { name: "Mintaka", rightAscension: 5.533444, declination: -0.299095, magnitude: 2.25 },
  { name: "Caph", rightAscension: 0.152968, declination: 59.149781, magnitude: 2.28 },
  { name: "Dschubba", rightAscension: 16.005557, declination: -22.62171, magnitude: 2.29 },
  { name: "Larawag", rightAscension: 16.836059, declination: -34.293232, magnitude: 2.29 },
  { name: "Merak", rightAscension: 11.030688, declination: 56.382426, magnitude: 2.34 },
  { name: "Izar", rightAscension: 14.749784, declination: 27.074207, magnitude: 2.35 },
  { name: "Enif", rightAscension: 21.736432, declination: 9.875009, magnitude: 2.38 },
  { name: "Ankaa", rightAscension: 0.438063, declination: -42.306084, magnitude: 2.40 },
  { name: "Phecda", rightAscension: 11.897179, declination: 53.694758, magnitude: 2.41 },
  { name: "Sabik", rightAscension: 17.172969, declination: -15.724907, magnitude: 2.43 },
  { name: "Scheat", rightAscension: 23.062905, declination: 28.082785, magnitude: 2.44 },
  { name: "Aludra", rightAscension: 7.401584, declination: -29.303106, magnitude: 2.45 },
  { name: "Alderamin", rightAscension: 21.309659, declination: 62.585574, magnitude: 2.45 },
  { name: "Navi", rightAscension: 0.945148, declination: 60.71674, magnitude: 2.47 },
  { name: "Markeb", rightAscension: 9.36856, declination: -55.010667, magnitude: 2.47 },
  { name: "Aljanah", rightAscension: 20.77019, declination: 33.970257, magnitude: 2.48 },
  { name: "Markab", rightAscension: 23.079348, declination: 15.205267, magnitude: 2.49 },
  { name: "Menkar", rightAscension: 3.037992, declination: 4.089737, magnitude: 2.54 },
  { name: "Zosma", rightAscension: 11.235139, declination: 20.523718, magnitude: 2.56 },
  { name: "Acrab", rightAscension: 16.09062, declination: -19.805453, magnitude: 2.56 },
  { name: "Arneb", rightAscension: 5.545504, declination: -17.822289, magnitude: 2.58 },
  { name: "Gienah", rightAscension: 12.263436, declination: -17.541929, magnitude: 2.58 },
  { name: "Ascella", rightAscension: 19.043536, declination: -29.880063, magnitude: 2.60 },
  { name: "Algieba", rightAscension: 10.332876, declination: 19.841489, magnitude: 2.61 },
  { name: "Zubeneschamali", rightAscension: 15.283448, declination: -9.382914, magnitude: 2.61 },
  { name: "Unukalhai", rightAscension: 15.737798, declination: 6.425629, magnitude: 2.63 },
  { name: "Phact", rightAscension: 5.660817, declination: -34.07411, magnitude: 2.65 },
  { name: "Mahasim", rightAscension: 5.995353, declination: 37.212585, magnitude: 2.65 },
  { name: "Kraz", rightAscension: 12.573121, declination: -23.396759, magnitude: 2.65 },
  { name: "Ruchbah", rightAscension: 1.430264, declination: 60.235284, magnitude: 2.66 },
  { name: "Muphrid", rightAscension: 13.911411, declination: 18.397717, magnitude: 2.68 },
  { name: "Hassaleh", rightAscension: 4.949895, declination: 33.1661, magnitude: 2.69 },
  { name: "Sheratan", rightAscension: 1.91067, declination: 20.808031, magnitude: 2.70 },
  { name: "Lesath", rightAscension: 17.512732, declination: -37.295813, magnitude: 2.70 },
  { name: "Kaus Media", rightAscension: 18.349901, declination: -29.828104, magnitude: 2.72 },
  { name: "Tarazed", rightAscension: 19.770994, declination: 10.613262, magnitude: 2.72 },
  { name: "Yed Prior", rightAscension: 16.239094, declination: -3.694323, magnitude: 2.73 },
  { name: "Athebyne", rightAscension: 16.399857, declination: 61.514214, magnitude: 2.73 },
  { name: "Imai", rightAscension: 12.252421, declination: -58.748927, magnitude: 2.75 },
  { name: "Zubenelgenubi", rightAscension: 14.847976, declination: -16.041777, magnitude: 2.75 },
  { name: "Cebalrai", rightAscension: 17.724542, declination: 4.5673, magnitude: 2.76 },
  { name: "Cursa", rightAscension: 5.130829, declination: -5.086446, magnitude: 2.78 },
  { name: "Kornephoros", rightAscension: 16.503667, declination: 21.489611, magnitude: 2.78 },
  { name: "Rastaban", rightAscension: 17.507212, declination: 52.301389, magnitude: 2.79 },
  { name: "Hatysa", rightAscension: 5.590551, declination: -5.909901, magnitude: 2.80 },
  { name: "Paikauhale", rightAscension: 16.598042, declination: -28.216017, magnitude: 2.82 },
  { name: "Kaus Borealis", rightAscension: 18.466178, declination: -25.421701, magnitude: 2.82 },
  { name: "Algenib", rightAscension: 0.220598, declination: 15.183594, magnitude: 2.83 },
  { name: "Nihal", rightAscension: 5.470756, declination: -20.759441, magnitude: 2.83 },
  { name: "Tureis", rightAscension: 8.125736, declination: -24.304324, magnitude: 2.83 },
  { name: "Alcyone", rightAscension: 3.79141, declination: 24.105136, magnitude: 2.85 },
  { name: "Vindemiatrix", rightAscension: 13.036277, declination: 10.959149, magnitude: 2.85 },
  { name: "Deneb Algedi", rightAscension: 21.784012, declination: -16.127287, magnitude: 2.85 },
  { name: "Tejat", rightAscension: 6.382674, declination: 22.513583, magnitude: 2.87 },
  { name: "Acamar", rightAscension: 2.971021, declination: -40.304672, magnitude: 2.88 },
  { name: "Albaldah", rightAscension: 19.162731, declination: -21.023615, magnitude: 2.88 },
  { name: "Gomeisa", rightAscension: 7.452512, declination: 8.289316, magnitude: 2.89 },
  { name: "Cor Caroli", rightAscension: 12.933796, declination: 38.318376, magnitude: 2.89 },
  { name: "Fang", rightAscension: 15.980865, declination: -26.114108, magnitude: 2.89 },
  { name: "Alniyat", rightAscension: 16.353143, declination: -25.592792, magnitude: 2.90 },
  { name: "Fawaris", rightAscension: 19.749577, declination: 45.13081, magnitude: 2.90 },
  { name: "Sadalsuud", rightAscension: 21.525981, declination: -5.571176, magnitude: 2.90 },
  { name: "Matar", rightAscension: 22.716705, declination: 30.221244, magnitude: 2.93 },
  { name: "Algorab", rightAscension: 12.497738, declination: -16.515431, magnitude: 2.94 },
  { name: "Sadalmelik", rightAscension: 22.096399, declination: -0.319849, magnitude: 2.95 },
  { name: "Zaurak", rightAscension: 3.967157, declination: -13.508516, magnitude: 2.97 },
  { name: "Tianguan", rightAscension: 5.627413, declination: 21.142544, magnitude: 2.97 },
  { name: "Alnasl", rightAscension: 18.096802, declination: -30.4241, magnitude: 2.98 },
  { name: "Okab", rightAscension: 19.090169, declination: 13.863477, magnitude: 2.99 },
  { name: "Pherkad", rightAscension: 15.345477, declination: 71.834017, magnitude: 3.00 },
  { name: "Xamidimura", rightAscension: 16.864509, declination: -38.04738, magnitude: 3.00 },
  { name: "Aldhanab", rightAscension: 21.898813, declination: -37.364855, magnitude: 3.00 },
  { name: "Megrez", rightAscension: 12.2571, declination: 57.032615, magnitude: 3.32 },
  { name: "Segin", rightAscension: 1.90659, declination: 63.670101, magnitude: 3.35 },
  { name: "Albireo", rightAscension: 19.512023, declination: 27.959692, magnitude: 3.37 },
];
