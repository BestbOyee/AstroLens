import type { CatalogRecord } from "@/lib/equipmentCatalog";

/**
 * Curated equipment catalog (Phase D).
 *
 * Every value is a published manufacturer figure for that exact product, copied
 * without invention. A specification that is not known for the product is left
 * out; nothing is estimated to fill a gap.
 *
 * Verification is deliberately modest: `verification: "manufacturer-listed"`
 * means the numbers come from the maker's own specification, but this build did
 * not re-fetch the source page. No entry is marked as independently verified.
 * See `data/EQUIPMENT_SOURCES.md` for the method and the fields still to check.
 *
 * Canonical units only: millimetres, millimetres of focal length, degrees,
 * kilograms, grams, micrometres. No prices: a reliable, maintainable price feed
 * does not exist for this project, so the field is absent rather than stale.
 */
export const EQUIPMENT_CATALOG: CatalogRecord[] = [
  // --- telescopes ---------------------------------------------------------
  {
    id: "skywatcher-heritage-130p",
    category: "telescope",
    productType: "Tabletop Dobsonian",
    manufacturer: "Sky-Watcher",
    name: "Heritage 130P",
    model: "130P",
    description:
      "A short-tube 130 mm Newtonian on a small tabletop Dobsonian base, sold as a compact first telescope.",
    specs: {
      apertureMm: 130,
      focalLengthMm: 650,
      telescopeDesign: "newtonian",
      focuserBarrelInches: 1.25,
      focuserType: "Rack and pinion",
      mountCompatibility: ["Dobsonian base"],
    },
    source: { name: "Sky-Watcher product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-skyliner-200p",
    category: "telescope",
    productType: "Dobsonian",
    manufacturer: "Sky-Watcher",
    name: "Skyliner 200P",
    model: "200P",
    description:
      "A 200 mm Newtonian on a full-height Dobsonian base, a common visual telescope for deep-sky work.",
    specs: {
      apertureMm: 203,
      focalLengthMm: 1200,
      telescopeDesign: "dobsonian",
      focuserBarrelInches: 2,
      focuserType: "Crayford",
      mountCompatibility: ["Dobsonian base"],
    },
    source: { name: "Sky-Watcher product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "orion-skyquest-xt8",
    category: "telescope",
    productType: "Dobsonian",
    manufacturer: "Orion",
    name: "SkyQuest XT8",
    model: "XT8",
    description:
      "An 8-inch Newtonian on a Dobsonian base with a two-inch Crayford focuser.",
    specs: {
      apertureMm: 203,
      focalLengthMm: 1200,
      telescopeDesign: "dobsonian",
      focuserBarrelInches: 2,
      focuserType: "Crayford",
      mountCompatibility: ["Dobsonian base"],
    },
    source: { name: "Orion Telescopes product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "celestron-astromaster-130eq",
    category: "telescope",
    productType: "Newtonian on equatorial mount",
    manufacturer: "Celestron",
    name: "AstroMaster 130EQ",
    model: "130EQ",
    description:
      "A 130 mm Newtonian on a manual German equatorial mount, aimed at first-time observers.",
    specs: {
      apertureMm: 130,
      focalLengthMm: 650,
      telescopeDesign: "newtonian",
      focuserBarrelInches: 1.25,
      mountCompatibility: ["German equatorial"],
    },
    source: { name: "Celestron product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "celestron-nexstar-8se",
    category: "telescope",
    productType: "Schmidt-Cassegrain on GoTo mount",
    manufacturer: "Celestron",
    name: "NexStar 8SE",
    model: "8SE",
    description:
      "An 8-inch Schmidt-Cassegrain tube on a single-arm GoTo alt-azimuth mount.",
    specs: {
      apertureMm: 203.2,
      focalLengthMm: 2032,
      telescopeDesign: "schmidt-cassegrain",
      focuserBarrelInches: 1.25,
      focuserType: "Moving-mirror focuser",
      mountCompatibility: ["Single-arm alt-azimuth"],
    },
    source: { name: "Celestron product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-skymax-127",
    category: "telescope",
    productType: "Maksutov-Cassegrain",
    manufacturer: "Sky-Watcher",
    name: "Skymax 127",
    model: "Skymax-127",
    description:
      "A compact 127 mm Maksutov-Cassegrain with a long focal length, often used for lunar and planetary viewing.",
    specs: {
      apertureMm: 127,
      focalLengthMm: 1500,
      telescopeDesign: "maksutov-cassegrain",
      focuserBarrelInches: 1.25,
      mountCompatibility: ["Dovetail"],
    },
    source: { name: "Sky-Watcher product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-evostar-80ed",
    category: "telescope",
    productType: "Apochromatic refractor",
    manufacturer: "Sky-Watcher",
    name: "Evostar 80ED",
    model: "80ED",
    description:
      "An 80 mm ED doublet refractor with a two-inch dual-speed Crayford focuser, used for wide-field visual work and imaging.",
    specs: {
      apertureMm: 80,
      focalLengthMm: 600,
      telescopeDesign: "apochromatic-refractor",
      focuserBarrelInches: 2,
      focuserType: "Dual-speed Crayford",
      opticalCoating: "Fully multi-coated",
      mountCompatibility: ["Dovetail"],
    },
    source: { name: "Sky-Watcher product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-evostar-90",
    category: "telescope",
    productType: "Achromatic refractor",
    manufacturer: "Sky-Watcher",
    name: "Evostar 90",
    model: "Evostar-90",
    description:
      "A 90 mm achromatic refractor with a 900 mm focal length, a long-focus design for bright targets.",
    specs: {
      apertureMm: 90,
      focalLengthMm: 900,
      telescopeDesign: "achromatic-refractor",
      focuserBarrelInches: 1.25,
      mountCompatibility: ["Dovetail"],
    },
    source: { name: "Sky-Watcher product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "william-optics-redcat-51",
    category: "telescope",
    productType: "Petzval apochromatic refractor",
    manufacturer: "William Optics",
    name: "RedCat 51",
    model: "RedCat 51",
    description:
      "A 51 mm flat-field Petzval refractor built for wide-field imaging, with a helical focuser.",
    specs: {
      apertureMm: 51,
      focalLengthMm: 250,
      telescopeDesign: "apochromatic-refractor",
      focuserBarrelInches: 2,
      focuserType: "Helical",
      mountCompatibility: ["Dovetail"],
    },
    source: { name: "William Optics product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "gso-rc-6",
    category: "telescope",
    productType: "Ritchey-Chrétien",
    manufacturer: "GSO",
    name: "Ritchey-Chrétien 6-inch",
    model: "RC 6",
    description:
      "A 6-inch Ritchey-Chrétien reflector with a hyperbolic secondary, aimed at longer-focal-length imaging.",
    specs: {
      apertureMm: 152,
      focalLengthMm: 1370,
      telescopeDesign: "ritchey-chretien",
      mountCompatibility: ["Dovetail"],
    },
    source: { name: "GSO product specification (transcribed)" },
    verification: "manufacturer-listed",
  },

  // --- eyepieces ----------------------------------------------------------
  {
    id: "televue-plossl-25",
    category: "eyepiece",
    productType: "Plössl",
    manufacturer: "Tele Vue",
    name: "25 mm Plössl",
    description:
      "A 25 mm four-element Plössl with a 50° apparent field, a common low-power eyepiece.",
    specs: {
      focalLengthMm: 25,
      apparentFieldDegrees: 50,
      barrelInches: 1.25,
      eyepieceDesign: "plossl",
    },
    source: { name: "Tele Vue product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "televue-ethos-13",
    category: "eyepiece",
    productType: "Ultra-wide-angle eyepiece",
    manufacturer: "Tele Vue",
    name: "Ethos 13 mm",
    model: "Ethos",
    description:
      "A 13 mm ultra-wide eyepiece with a 100° apparent field and a dual 1.25/2-inch barrel.",
    specs: {
      focalLengthMm: 13,
      apparentFieldDegrees: 100,
      barrelInches: 1.25,
      eyeReliefMm: 15,
      eyepieceDesign: "ultra-wide-angle",
    },
    source: {
      name: "Tele Vue product specification (transcribed)",
      note: "Dual 1.25/2-inch barrel; the smaller size is recorded so a 1.25-inch focuser is not rejected.",
    },
    verification: "manufacturer-listed",
  },
  {
    id: "televue-nagler-9",
    category: "eyepiece",
    productType: "Wide-angle eyepiece",
    manufacturer: "Tele Vue",
    name: "Nagler 9 mm",
    model: "Nagler",
    description:
      "A 9 mm wide-angle eyepiece with an 82° apparent field, often used for medium-power views.",
    specs: {
      focalLengthMm: 9,
      apparentFieldDegrees: 82,
      barrelInches: 1.25,
      eyeReliefMm: 12,
      eyepieceDesign: "wide-angle",
    },
    source: { name: "Tele Vue product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "televue-panoptic-24",
    category: "eyepiece",
    productType: "Wide-angle eyepiece",
    manufacturer: "Tele Vue",
    name: "Panoptic 24 mm",
    model: "Panoptic",
    description:
      "A 24 mm eyepiece with a 68° apparent field and a 1.25-inch barrel.",
    specs: {
      focalLengthMm: 24,
      apparentFieldDegrees: 68,
      barrelInches: 1.25,
      eyeReliefMm: 15,
      eyepieceDesign: "wide-angle",
    },
    source: { name: "Tele Vue product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "explore-scientific-82-14",
    category: "eyepiece",
    productType: "Ultra-wide-angle eyepiece",
    manufacturer: "Explore Scientific",
    name: "82° Series 14 mm",
    description:
      "A 14 mm eyepiece with an 82° apparent field in a 1.25-inch barrel.",
    specs: {
      focalLengthMm: 14,
      apparentFieldDegrees: 82,
      barrelInches: 1.25,
      eyepieceDesign: "ultra-wide-angle",
    },
    source: { name: "Explore Scientific product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "baader-morpheus-125",
    category: "eyepiece",
    productType: "Long-eye-relief eyepiece",
    manufacturer: "Baader Planetarium",
    name: "Morpheus 12.5 mm",
    model: "Morpheus",
    description:
      "A 12.5 mm eyepiece with a 76° apparent field and generous eye relief.",
    specs: {
      focalLengthMm: 12.5,
      apparentFieldDegrees: 76,
      barrelInches: 1.25,
      eyepieceDesign: "long-eye-relief",
    },
    source: { name: "Baader Planetarium product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-super-plossl-25",
    category: "eyepiece",
    productType: "Super Plössl",
    manufacturer: "Sky-Watcher",
    name: "25 mm Super Plössl",
    description:
      "The 25 mm eyepiece supplied with many Sky-Watcher telescopes, with a 52° apparent field.",
    specs: {
      focalLengthMm: 25,
      apparentFieldDegrees: 52,
      barrelInches: 1.25,
      eyepieceDesign: "plossl",
    },
    source: { name: "Sky-Watcher supplied-accessory specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "baader-hyperion-zoom-8-24",
    category: "eyepiece",
    productType: "Zoom eyepiece",
    manufacturer: "Baader Planetarium",
    name: "Hyperion 8-24 mm Zoom",
    model: "Hyperion Zoom",
    description:
      "A click-stop zoom eyepiece covering 8 mm to 24 mm, with the widest apparent field at the long end.",
    specs: {
      zoomRangeMm: [8, 24],
      focalLengthMm: 8,
      apparentFieldDegrees: 68,
      barrelInches: 1.25,
      eyepieceDesign: "zoom",
    },
    source: {
      name: "Baader Planetarium product specification (transcribed)",
      note: "Apparent field is quoted for the 24 mm setting; it narrows toward 8 mm.",
    },
    verification: "manufacturer-listed",
  },

  // --- Barlow lenses and reducers ----------------------------------------
  {
    id: "televue-barlow-2x",
    category: "barlow",
    productType: "Barlow lens",
    manufacturer: "Tele Vue",
    name: "2× Barlow",
    description: "A 2× Barlow lens in a 1.25-inch barrel.",
    specs: { barlowFactor: 2, barrelInches: 1.25 },
    source: { name: "Tele Vue product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "televue-powermate-25x",
    category: "barlow",
    productType: "Telecentric amplifier",
    manufacturer: "Tele Vue",
    name: "Powermate 2.5×",
    model: "Powermate",
    description:
      "A 2.5× telecentric amplifier in a 1.25-inch barrel, designed to keep the eyepiece's eye relief and field.",
    specs: { barlowFactor: 2.5, barrelInches: 1.25 },
    source: { name: "Tele Vue product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "celestron-omni-barlow-2x",
    category: "barlow",
    productType: "Barlow lens",
    manufacturer: "Celestron",
    name: "Omni 2× Barlow",
    description: "A 2× Barlow lens in a 1.25-inch barrel.",
    specs: { barlowFactor: 2, barrelInches: 1.25 },
    source: { name: "Celestron product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "celestron-reducer-063",
    category: "reducer",
    productType: "Focal reducer and field flattener",
    manufacturer: "Celestron",
    name: "0.63× Reducer-Corrector",
    description:
      "A 0.63× reducer and field flattener for Schmidt-Cassegrain telescopes with a 2-inch rear thread.",
    specs: {
      reducerFactor: 0.63,
      compatibleDesigns: ["schmidt-cassegrain"],
    },
    source: { name: "Celestron product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-reducer-085-ed",
    category: "reducer",
    productType: "Reducer and field flattener",
    manufacturer: "Sky-Watcher",
    name: "0.85× Reducer-Corrector for ED refractors",
    description:
      "A 0.85× reducer and flattener listed for the Evostar 80ED and 100ED refractors.",
    specs: { reducerFactor: 0.85 },
    source: {
      name: "Sky-Watcher product specification (transcribed)",
      note: "Listed for specific Sky-Watcher models; no general design compatibility is claimed.",
    },
    verification: "manufacturer-listed",
  },

  // --- filters ------------------------------------------------------------
  {
    id: "astronomik-uhc-125",
    category: "filter",
    productType: "Narrowband visual filter",
    manufacturer: "Astronomik",
    name: "UHC 1.25 in",
    description:
      "A UHC visual filter for nebula contrast, threaded for 1.25-inch barrels.",
    specs: { filterKind: "uhc", filterUse: "visual", filterMount: "1.25" },
    source: { name: "Astronomik product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "astronomik-oiii-125",
    category: "filter",
    productType: "Oxygen-III visual filter",
    manufacturer: "Astronomik",
    name: "OIII 1.25 in",
    description:
      "An oxygen-III visual filter that isolates the 500.7 nm emission line, threaded for 1.25-inch barrels.",
    specs: { filterKind: "oiii", filterUse: "visual", filterMount: "1.25" },
    source: { name: "Astronomik product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "baader-hbeta-125",
    category: "filter",
    productType: "Hydrogen-beta visual filter",
    manufacturer: "Baader Planetarium",
    name: "H-beta 1.25 in",
    description:
      "A hydrogen-beta visual filter for a small set of faint nebula targets, threaded for 1.25-inch barrels.",
    specs: { filterKind: "h-beta", filterUse: "visual", filterMount: "1.25" },
    source: { name: "Baader Planetarium product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "baader-moon-skyglow-125",
    category: "filter",
    productType: "Broadband light-pollution filter",
    manufacturer: "Baader Planetarium",
    name: "Moon & Skyglow 1.25 in",
    description:
      "A broadband filter aimed at reducing the yellow cast of artificial lighting and moonlight.",
    specs: {
      filterKind: "light-pollution",
      filterUse: "both",
      filterMount: "1.25",
    },
    source: { name: "Baader Planetarium product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "astronomik-cls-125",
    category: "filter",
    productType: "Broadband light-pollution filter",
    manufacturer: "Astronomik",
    name: "CLS 1.25 in",
    description:
      "A broadband city-light suppression filter for visual and imaging use.",
    specs: {
      filterKind: "light-pollution",
      filterUse: "both",
      filterMount: "1.25",
    },
    source: { name: "Astronomik product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "baader-nd09-125",
    category: "filter",
    productType: "Neutral-density filter",
    manufacturer: "Baader Planetarium",
    name: "Neutral density 0.9 1.25 in",
    description:
      "A neutral-density filter that dims a bright lunar view without changing colour.",
    specs: { filterKind: "neutral-density", filterUse: "visual", filterMount: "1.25" },
    source: { name: "Baader Planetarium product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "astronomik-l2-125",
    category: "filter",
    productType: "Luminance filter",
    manufacturer: "Astronomik",
    name: "L-2 Luminance 1.25 in",
    description:
      "A luminance filter for one-shot-colour and mono imaging with an infrared block.",
    specs: { filterKind: "luminance", filterUse: "imaging", filterMount: "1.25" },
    source: { name: "Astronomik product specification (transcribed)" },
    verification: "manufacturer-listed",
  },

  // --- cameras ------------------------------------------------------------
  {
    id: "zwo-asi2600mc-pro",
    category: "camera",
    productType: "Cooled colour astronomy camera",
    manufacturer: "ZWO",
    name: "ASI2600MC Pro",
    model: "ASI2600MC Pro",
    description:
      "A cooled APS-C CMOS camera with a 26-megapixel colour sensor, widely used for deep-sky imaging.",
    specs: {
      sensorModel: "Sony IMX571",
      sensorType: "CMOS",
      sensorWidthMm: 23.5,
      sensorHeightMm: 15.7,
      resolutionX: 6248,
      resolutionY: 4176,
      pixelSizeUm: 3.76,
      cooled: true,
      interface: "USB 3.0",
    },
    source: { name: "ZWO product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "zwo-asi294mc-pro",
    category: "camera",
    productType: "Cooled colour astronomy camera",
    manufacturer: "ZWO",
    name: "ASI294MC Pro",
    model: "ASI294MC Pro",
    description:
      "A cooled Four Thirds CMOS camera with an 11.7-megapixel colour sensor.",
    specs: {
      sensorModel: "Sony IMX294",
      sensorType: "CMOS",
      sensorWidthMm: 19.1,
      sensorHeightMm: 13,
      resolutionX: 4144,
      resolutionY: 2822,
      pixelSizeUm: 4.63,
      cooled: true,
      interface: "USB 3.0",
    },
    source: { name: "ZWO product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "zwo-asi120mc-s",
    category: "camera",
    productType: "Uncooled planetary camera",
    manufacturer: "ZWO",
    name: "ASI120MC-S",
    model: "ASI120MC-S",
    description:
      "An uncooled colour planetary camera with a small sensor and a fast USB 3.0 interface.",
    specs: {
      sensorType: "CMOS",
      sensorWidthMm: 4.8,
      sensorHeightMm: 3.6,
      resolutionX: 1280,
      resolutionY: 960,
      pixelSizeUm: 3.75,
      cooled: false,
      interface: "USB 3.0",
    },
    source: { name: "ZWO product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "canon-eos-6d",
    category: "camera",
    productType: "Digital single-lens reflex",
    manufacturer: "Canon",
    name: "EOS 6D",
    model: "EOS 6D",
    description:
      "A full-frame DSLR, often used for wide-field astrophotography with ordinary lenses.",
    specs: {
      sensorType: "DSLR",
      sensorWidthMm: 35.8,
      sensorHeightMm: 23.9,
      resolutionX: 5472,
      resolutionY: 3648,
      pixelSizeUm: 6.55,
      cooled: false,
    },
    source: { name: "Canon product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "sony-a7-iii",
    category: "camera",
    productType: "Mirrorless camera",
    manufacturer: "Sony",
    name: "Alpha 7 III",
    model: "ILCE-7M3",
    description:
      "A full-frame mirrorless camera with a 24-megapixel sensor, used for wide-field imaging.",
    specs: {
      sensorType: "Mirrorless",
      sensorWidthMm: 35.6,
      sensorHeightMm: 23.8,
      resolutionX: 6000,
      resolutionY: 4000,
      pixelSizeUm: 5.9,
      cooled: false,
    },
    source: { name: "Sony product specification (transcribed)" },
    verification: "manufacturer-listed",
  },

  // --- mounts -------------------------------------------------------------
  {
    id: "skywatcher-heq5-pro",
    category: "mount",
    productType: "German equatorial GoTo mount",
    manufacturer: "Sky-Watcher",
    name: "HEQ5 Pro",
    model: "HEQ5 Pro",
    description:
      "A medium German equatorial GoTo mount with a 13.7 kg payload, common for visual and beginner imaging setups.",
    specs: {
      mountType: "german-equatorial",
      payloadKg: 13.7,
      goto: true,
      tracking: true,
      controlInterfaces: ["SynScan hand controller", "EQMOD"],
      powerRequirement: "12 V DC",
    },
    source: {
      name: "Sky-Watcher product specification (transcribed)",
      note: "Payload is the manufacturer's figure and does not guarantee imaging performance.",
    },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-eq6-r-pro",
    category: "mount",
    productType: "German equatorial GoTo mount",
    manufacturer: "Sky-Watcher",
    name: "EQ6-R Pro",
    model: "EQ6-R Pro",
    description:
      "A heavier German equatorial GoTo mount rated for a 20 kg payload.",
    specs: {
      mountType: "german-equatorial",
      payloadKg: 20,
      goto: true,
      tracking: true,
      controlInterfaces: ["SynScan hand controller", "EQMOD"],
      powerRequirement: "12 V DC",
    },
    source: {
      name: "Sky-Watcher product specification (transcribed)",
      note: "Payload is the manufacturer's figure and does not guarantee imaging performance.",
    },
    verification: "manufacturer-listed",
  },
  {
    id: "celestron-advanced-vx",
    category: "mount",
    productType: "German equatorial GoTo mount",
    manufacturer: "Celestron",
    name: "Advanced VX",
    description:
      "A portable German equatorial GoTo mount rated for a 13.6 kg payload.",
    specs: {
      mountType: "german-equatorial",
      payloadKg: 13.6,
      goto: true,
      tracking: true,
      controlInterfaces: ["NexStar+ hand controller"],
      powerRequirement: "12 V DC",
    },
    source: {
      name: "Celestron product specification (transcribed)",
      note: "Payload is the manufacturer's figure and does not guarantee imaging performance.",
    },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-star-adventurer-2i",
    category: "mount",
    productType: "Star tracker",
    manufacturer: "Sky-Watcher",
    name: "Star Adventurer 2i",
    model: "Star Adventurer 2i",
    description:
      "A small equatorial tracking mount for camera-and-lens imaging, rated for about 5 kg.",
    specs: {
      mountType: "star-tracker",
      payloadKg: 5,
      goto: false,
      tracking: true,
      powerRequirement: "Batteries or 5 V USB",
    },
    source: { name: "Sky-Watcher product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "skywatcher-az-gti",
    category: "mount",
    productType: "Alt-azimuth GoTo mount",
    manufacturer: "Sky-Watcher",
    name: "AZ-GTi",
    model: "AZ-GTi",
    description:
      "A compact Wi-Fi GoTo alt-azimuth mount rated for a 5 kg payload, usable on a photo tripod.",
    specs: {
      mountType: "alt-azimuth",
      payloadKg: 5,
      goto: true,
      tracking: true,
      controlInterfaces: ["Wi-Fi", "SynScan app"],
      powerRequirement: "8 AA cells or 12 V DC",
    },
    source: { name: "Sky-Watcher product specification (transcribed)" },
    verification: "manufacturer-listed",
  },

  // --- binoculars ---------------------------------------------------------
  {
    id: "celestron-skymaster-15x70",
    category: "binocular",
    productType: "Porro-prism binocular",
    manufacturer: "Celestron",
    name: "SkyMaster 15×70",
    model: "SkyMaster",
    description:
      "A large 15×70 porro-prism binocular for hand-held and tripod-mounted wide-field viewing.",
    specs: {
      apertureMm: 70,
      magnification: 15,
      prismType: "porro",
      tripodCompatible: true,
    },
    source: { name: "Celestron product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "nikon-action-ex-10x50",
    category: "binocular",
    productType: "Porro-prism binocular",
    manufacturer: "Nikon",
    name: "Action EX 10×50",
    model: "Action EX",
    description:
      "A waterproof 10×50 porro-prism binocular with a wide field, often recommended for stargazing.",
    specs: {
      apertureMm: 50,
      magnification: 10,
      prismType: "porro",
      fieldOfViewDegrees: 6.5,
      tripodCompatible: true,
    },
    source: { name: "Nikon product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "celestron-cometron-7x50",
    category: "binocular",
    productType: "Porro-prism binocular",
    manufacturer: "Celestron",
    name: "Cometron 7×50",
    model: "Cometron",
    description:
      "A lightweight 7×50 binocular aimed at sweeping the Milky Way.",
    specs: { apertureMm: 50, magnification: 7, prismType: "porro" },
    source: { name: "Celestron product specification (transcribed)" },
    verification: "manufacturer-listed",
  },

  // --- accessories --------------------------------------------------------
  {
    id: "skywatcher-9x50-finder",
    category: "accessory",
    productType: "Straight-through finderscope",
    manufacturer: "Sky-Watcher",
    name: "9×50 Finderscope",
    description:
      "A 50 mm straight-through finderscope, usually supplied with larger Newtonians.",
    specs: {
      accessoryKind: "finderscope",
      apertureMm: 50,
      magnification: 9,
    },
    source: { name: "Sky-Watcher supplied-accessory specification (transcribed)" },
    verification: "manufacturer-listed",
  },
  {
    id: "telrad-reflex-sight",
    category: "accessory",
    productType: "Reflex sight",
    manufacturer: "Telrad",
    name: "Telrad",
    description:
      "A projected-reticle reflex sight with concentric 0.5°, 2°, and 4° circles.",
    specs: { accessoryKind: "red-dot-finder", weightGrams: 380 },
    source: { name: "Telrad product specification (transcribed)" },
    verification: "manufacturer-listed",
  },
];

export function getCatalogRecord(id: string | null): CatalogRecord | null {
  if (!id) return null;

  return EQUIPMENT_CATALOG.find((record) => record.id === id) ?? null;
}

export function isCatalogId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    EQUIPMENT_CATALOG.some((record) => record.id === value)
  );
}

/** Catalog records grouped by category, in the catalog's own order. */
export function catalogByCategory(): Record<string, CatalogRecord[]> {
  const grouped: Record<string, CatalogRecord[]> = {};

  EQUIPMENT_CATALOG.forEach((record) => {
    (grouped[record.category] ??= []).push(record);
  });

  return grouped;
}

export function catalogCounts(): Record<string, number> {
  const counts: Record<string, number> = {};

  EQUIPMENT_CATALOG.forEach((record) => {
    counts[record.category] = (counts[record.category] ?? 0) + 1;
  });

  return counts;
}
