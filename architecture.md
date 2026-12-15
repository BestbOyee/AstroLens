# AstroLens — Architecture

## 1. What the project is

AstroLens is a mobile-first web app that answers one question: **given where I am standing, what can I actually see in the sky right now, and how good will it look?**

It is not a planetarium and not an observing-log app. One evaluation pipeline turns six inputs into a transparent 0–100 comparative suitability index per target:

1. **Observer location** (latitude, longitude, elevation) — editable or from the browser Geolocation API.
2. **A user-modeled horizon** — obstruction altitudes per compass direction, either typed in per 45° direction or captured with a guided 24-sector camera scan of the real skyline.
3. **Sky geometry and darkness** — object altitude/azimuth from `astronomy-engine`, airmass, Sun altitude for twilight, and a user-selected Bortle light-pollution class.
4. **Weather** — cloud cover, humidity, wind, temperature, and model visibility from Open-Meteo; missing or failed weather is disclosed and leaves the astronomical evaluation running.
5. **Lunar conditions** — Moon altitude, azimuth, phase, illuminated fraction, and angular separation from the target, with object-dependent sensitivity.
6. **Equipment** — the selected representative telescope and eyepiece, used for aperture, magnification, estimated true field, and target framing.

The app is entirely client-side: there are no API routes, server actions, database, auth, or environment variables. Astronomy math, image segmentation (via a Hugging Face transformer model run in the browser), and persistence (`localStorage`) all happen in the browser.

Three unlinked diagnostic pages (`/test-astronomy`, `/test-horizon`, `/accuracy`) validate the visibility engine, the segmentation model, and the scanner benchmark against fixed inputs and sample photos; `/settings` links to them under Diagnostics. They live in the `app/(diagnostics)` route group, which exists only to attach a shared `noindex` metadata layout; `robots.txt` disallows them too. The equipment browser now lives inside Settings rather than on its own route.

---

## 2. Stack and versions

| Concern | Choice |
| --- | --- |
| Framework | Next.js **16.5.1** (App Router, Turbopack; pinned — 16.4.0 had a critical advisory affecting Cache Components) |
| UI | React **19.3.0**, TypeScript 5 (`strict`) |
| Styling | Tailwind CSS **v4** via `@tailwindcss/turbopack` loader, `@import "tailwindcss"` in `app/globals.css` |
| Astronomy math | `astronomy-engine` **2.1.19** |
| 3D rendering | `three` **0.187.0**, `@react-three/fiber` **9.8.2** (client-only, loaded only for the Sky route's 3D view) |
| ML segmentation | `@huggingface/transformers` **4.3.2** (Transformers.js) running `Xenova/segformer-b2-finetuned-ade-512-512` |
| Weather | Open-Meteo public forecast API (no key) |
| Tests | Vitest **3.2.7**, `environment: "node"`, `lib/**/*.test.ts` only |
| Fonts | `next/font/google` — Geist + Geist Mono |

`next.config.ts` enables:

- `cacheComponents: true` and `partialPrefetching: true` (Next 16 cache/prefetch model).
- `turbopack.rules` mapping `*.css` to the Tailwind Turbopack loader.
- `allowedDevOrigins` for `127.0.0.1`, `192.168.*.*`, `10.*.*.*`, and the `172.16–172.31.*.*` ranges, so a phone on the LAN can load `/_next` assets during `next dev`.
- `experimental.agentFeedback: true` — causes `next dev` to regenerate the two marker blocks in `AGENTS.md`.

Scripts: `dev`, `build`, `start`, `lint` (`eslint`), `typecheck` (`next typegen && tsc --noEmit`), `test` (watch), `test:run` (`vitest run`).

---

## 3. Runtime topology

```
Browser (all logic is here)
├── App Router pages (mostly "use client")
├── ObservatoryProvider (React context)
│     └── localStorage: "astrolens-settings-v2" (legacy keys read once)
├── lib/*  pure astronomy + scoring + ML glue
├── astronomy-engine (bundled, no network)
├── Hugging Face CDN ── model weights downloaded on first scan/benchmark
├── api.open-meteo.com ── current weather, polled every 10 min
└── Device hardware APIs: getUserMedia (camera), DeviceOrientationEvent,
    Geolocation
```

Consequences that shape the code:

- Camera, motion sensors, and geolocation generally require **HTTPS or localhost**; all UI copy says so.
- First horizon scan is slow/offline-hostile because the SegFormer weights are fetched on demand; the scanner explicitly does capture and analysis on separate paths so the model download never blocks the 360° sweep. Neither the weights nor the model runtime download until the scanner is actually on screen, so opening Settings to change an eyepiece costs nothing.
- Nothing is shared between users or devices; every setting is per-browser.

---

## 4. Directory map

```
app/
  layout.tsx                    Root layout: fonts, metadata, viewport,
                                ObservatoryProvider + AppNavigation shell
  page.tsx                      Landing page (CTA to /sky)
  globals.css                   Tailwind v4 import, theme vars, base sizing
  sky/page.tsx                  "Explore the Sky": recommendations + sky map
  sky/3d/page.tsx               Phase 10 3D sky route (client-only renderer)
  recommendations/page.tsx      "Observe": profile settings, Bortle, weather,
                                horizon scanner, manual horizon + location
  telescopes/page.tsx           Representative telescope/eyepiece catalog,
                                comparison, recommendation handoff (client)
  objects/[id]/page.tsx         Prerendered object detail page (404 for
                                unknown ids)
  error.tsx                     Route error boundary (nav stays visible)
  global-error.tsx              Root-layout fallback with inline styles
  not-found.tsx                 Custom 404 back into the four views
  privacy/page.tsx              User-facing data and limitation notes
  robots.ts / manifest.ts       Crawler rules and install metadata
  (diagnostics)/
    layout.tsx                  noindex metadata for the debug pages
    test-astronomy/page.tsx      Debug: visibility engine for 5 bodies at NYC
    test-horizon/page.tsx        Debug: SegFormer on 5 sample photos
    accuracy/page.tsx            Scanner accuracy benchmark

components/
  AppNavigation.tsx             Sticky desktop header + mobile bottom tab bar
  Onboarding.tsx                Five-card first-run intro (skippable, once)
  SetupPrompt.tsx               "Set your location" banner on / until confirmed
  OfflineNotice.tsx             navigator.onLine banner under the nav
  TimeZoneNote.tsx              Device-vs-site time zone warning
  DiagnosticsReporter.tsx       window error/unhandledrejection capture
  settings/DataPrivacy.tsx      Export/delete all data, error-log export
  HorizonScanner.tsx            24-sector guided camera scan + image analysis
                                (the largest file in the repo)
  CameraCalibrationPanel.tsx    Guided horizon-reference camera calibration
  HorizonEditor.tsx             8-direction manual obstruction sliders/inputs
  HorizonScanReview.tsx         Manual verification of scanned skyline heights
  LocationSelector.tsx          Geolocation, coordinate entry, saved sites
  Sky3DLoader.tsx               WebGL check + lazy dynamic import + fallback
  sky/SkyView3D.tsx             Look controls, zoom, HUD, resets, Canvas
  sky/SkyScene3D.tsx            Full-sphere dome, ground veil, horizon
                                ring/ticks, cardinal/zenith labels,
                                declarative camera orientation
  WeatherPanel.tsx              Weather readout
  HorizonProfile.tsx            empty placeholder (0 bytes)
  ObjectCard.tsx                empty placeholder (0 bytes)
  RecommendationList.tsx        empty placeholder (0 bytes)
  recommendations/
    RecommendationCard.tsx      Full card + compact row, category scores,
                                explanation, 3D handoff
    ConditionsPanel.tsx         Sun, Moon, weather, equipment summary
    TelescopeSelector.tsx       Shared telescope/eyepiece selector
    TimePreviewControl.tsx      Up-to-six-hour preview scrubber for /sky
    SaveTargetButton.tsx        Save/unsave toggle for the observing list
  planner/
    AltitudeTimeline.tsx        Altitude/twilight/obstruction chart for /plan
  journal/
    ObservationForm.tsx         Observation entry/edit form with sketch pad
    SketchPad.tsx               Canvas sketch capture (JPEG data URL)
  TelescopeSelector.tsx         legacy empty placeholder (0 bytes)
  VisibilityScore.tsx           empty placeholder (0 bytes)

context/
  ObservatoryContext.tsx        Shared location / horizon / Bortle state +
                                localStorage persistence and validation

data/
  objects.ts                    10-object observing catalog with published
                                angular sizes for M31/M42/M45
  constellations.ts             empty placeholder (0 bytes)
  telescopes.ts                 Representative telescopes, eyepieces, FOV
                                helpers, and default selection

hooks/
  useCurrentWeather.ts          Open-Meteo fetch + 10-minute polling
  useCameraCalibration.ts       Per-device calibration from localStorage
                                (hydration-safe external store)

lib/
  astronomy.ts                  Body + fixed-coordinate → alt/az
  catalogPositions.ts           Catalog → PositionedObject (solar system + DSO)
  deepSky.ts                    Older single-object DSO helper (unused)
  horizon.ts                    Horizon profile interpolation + source labels
  horizonMeasurements.ts        Provenance, uncertainty, stored-profile parsing
  horizonRescan.ts              Rescan targets + old/new comparison
  skyCoordinates.ts             Alt/az ↔ right-handed East–Up–South vectors
  webgl.ts                      One-time WebGL capability store
  captureQuality.ts             Capture validation (motion, exposure,
                                sharpness, orientation, detection)
  scanGuidance.ts               Sector issue priorities + guided target
                                selection (pure)
  horizonReview.ts              Review flags, validation, prioritisation,
                                bulk suggestions, save gate (pure)
  cameraCalibration.ts          FOV + sensor pitch calibration, pinhole row →
                                physical altitude, storage validation
  horizonScanIntegration.ts     Merge reviewed measurements into a profile
  lightPollution.ts             Bortle → 0–1 darkness factor
  objectProfiles.ts             Per-body/per-type visibility profiles
  observingConditions.ts        Sun/twilight, Moon/phase/interference,
                                airmass, weather assessment
  targetMetadata.ts             Angular size + mean surface brightness
  equipment.ts                  Aperture/magnification/FOV suitability
  recommendationModel.ts        Hard/soft factor model + explanations
  recommendationCategories.ts   Best now / planetary / deep-sky / equipment /
                                blocked grouping
  recommendations.ts            Single report/evaluation pipeline (used by /sky)
  observingWindows.ts           Six-hour planning sweep over the same model
  hourlyWeather.ts              Open-Meteo hourly parsing + nearest-hour lookup
  observingList.ts              Saved-target validation, toggle, limit
  sessionPlanner.ts             Night schedule, windows, block ordering
  astronomyEvents.ts            Meteor showers, eclipses, oppositions,
                                conjunctions, elongations, local visibility
  planetaryObservation.ts       Planet phases, angular size, rise/transit/set,
                                equipment framing advice
  satellitePasses.ts            TLE parsing, SGP4 look angles, pass windows,
                                Earth-shadow visibility
  observationJournal.ts         Record validation, filters, statistics
  skySegmentation.ts            SegFormer sky mask + boundary extraction (lazy)
  segmentationStatus.ts         Model download state, no heavy imports
  diagnostics.ts                Local-only error log + JSON export
  urlState.ts                   URL query store (view/planet/tab)
  skylineDetection.ts           Detection outcomes + hybrid candidate fusion
  visibility.ts                 Single-body visibility score + reasons
                                (legacy diagnostic, not the /sky ranking)
  weather.ts                    empty placeholder (0 bytes)
  *.test.ts                     38 Vitest files (see §10)

public/
  test-images/*.jpg             5 photos for the segmentation benchmark
  *.svg                         leftover create-next-app assets
types/
  astronomy.ts                  All domain types/interfaces
```

Path alias: `@/*` → repository root (`tsconfig.json`).

---

## 5. Domain model (`types/astronomy.ts`)

| Type | Meaning / units |
| --- | --- |
| `ObserverLocation` | `latitude` −90..90, `longitude` −180..180, optional `elevation` in metres (defaults to 0) |
| `SkyPosition` | `altitude` degrees above the mathematical horizon (can be negative), `azimuth` degrees normalized to [0, 360) |
| `AstronomicalObject` | Catalog entry: `id`, `name`, `type` (`star\|planet\|galaxy\|nebula\|cluster\|moon`), `magnitude`, `description`, optional `body` (an `astronomy-engine` body name such as `"Mars"`), optional `bestViewingAltitude`, `lightPollutionSensitivity` (0–1), optional fixed `rightAscension` (hours 0–24) / `declination` (degrees −90..90), and optional published `angularWidthArcminutes` / `angularHeightArcminutes` with a source label |
| `PositionedObject` | `AstronomicalObject` + `position` + `isAboveHorizon` |
| `HorizonPoint` | `azimuth` degrees, `altitude` degrees of obstruction (0–90 in practice) |
| `HorizonProfile` | `{ points: HorizonPoint[] }` — empty means a clear, unobstructed horizon |
| `WeatherConditions` | Basic weather shape with cloud cover, optional model visibility, humidity, temperature, and wind |
| `MoonConditions` | Topocentric lunar altitude/azimuth, illuminated fraction 0–1, phase name, and ecliptic phase angle (0° new → 180° full) |
| `Telescope` / `Eyepiece` | Representative, explicitly non-product-specific equipment profiles; eyepiece apparent field is an illustrative 52° used only for true-field estimation |
| `VisibilityResult` | `visible`, `score` 0–100, `reasons[]`, `altitude`, `azimuth` — the legacy single-body shape |
| `LightPollutionConditions` | `bortleClass` integer 1–9 |
| `VisibilityProfile` | per-object `magnitude`, `minimumUsefulAltitude`, `lightPollutionSensitivity` |

**Angle convention used everywhere:** azimuth 0° = North, 90° = East, 180° = South, 270° = West (clockwise). Altitude 0° = horizon, 90° = zenith. Right ascension is in *hours*, not degrees.

### Lights and darks

The app ships one dark theme: `<html class="dark">` plus `@custom-variant dark (&:where(.dark, .dark *))` in `globals.css` makes every `dark:` utility permanently active, and `--background`/`--foreground` are the observatory values. This is deliberate — the tool is used at night — so a page should not reintroduce `prefers-color-scheme` behaviour. Remaining `text-gray-*`/`border-*` classes are inherited from earlier pages; new UI uses the `observatory-*` tokens.

---

## 6. Core engines

### 6.1 Positions (`lib/astronomy.ts`, `lib/catalogPositions.ts`)

- `getBodyPosition(body, location, date)` — builds an `Astronomy.Observer`, calls `Astronomy.Equator(..., ofdate=true, aberration=true)` then `Astronomy.Horizon(...)`, normalizes azimuth.
- `getDeepSkyPosition(ra, dec, location, date)` — validates RA ∈ [0, 24) and Dec ∈ [−90, 90] and throws otherwise; delegates to `lib/starField.ts`, which applies precession/nutation and the app's normal refraction model. Catalog coordinates are J2000, so the old direct `Astronomy.Horizon` call (which treats input as of-date) was about 0.36° off by 2026.
- `lib/starField.ts#getStarFieldPositions(stars, location, date)` — one `Rotation_EQJ_HOR` for the whole batch, catalog proper motion applied from J2000 first, then `HorizonFromVector(..., "normal")` per star. `lib/starField.test.ts` cross-checks it against an independent precession-plus-`Horizon()` path.
- `getCatalogPositions(objects, location, date)` — splits the catalog: entries with `body` go through the solar-system path (`getSolarSystemPositions`), entries with RA/Dec through the deep-sky path (`getDeepSkyPositions`). Objects with neither are dropped. The current catalog yields 9 solar-system + 13 curated deep-sky + 96 imported Messier = 118 positioned objects (`lib/catalogPositions.test.ts` pins the relationship).
- `lib/deepSky.ts#getDeepSkyObjectPosition` is an earlier duplicate of the same math and is **not imported anywhere** — dead code kept from an earlier commit.

The catalog (`data/objects.ts`) contains: Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, thirteen curated deep-sky objects (Andromeda Galaxy, Triangulum Galaxy, Whirlpool Galaxy, Orion Nebula, Crab Nebula, Lagoon Nebula, Dumbbell Nebula, Ring Nebula, Pleiades, Beehive Cluster, Hercules Cluster, Omega Centauri, 47 Tucanae), and 96 Messier objects imported from OpenNGC (`data/deepSkyObjects.ts`, `data/deep-sky-catalog.v1.json`). Deep-sky entries carry J2000 right ascension and declination, a published magnitude and its band (`V` or `B`), published angular dimensions, the catalog those dimensions came from, constellation, and Messier/NGC/IC designations; nothing is interpolated or estimated. M24 (star cloud) and M73 (asterism) are skipped because the object model has no such category, and M40 is absent from OpenNGC's Messier rows.

### 6.1b Star catalog (`lib/starCatalog.ts`, `lib/starField.ts`)

`data/stars.ts` keeps the 143 curated IAU-CSN names and positions. `data/star-catalog.v1.json` holds HYG v3.8 rows to V ≤ 6.5 (plus two constellation-line endpoints at V 6.6/6.65). `mergeStarCatalog` matches each curated star to a HYG row within 0.05° and 0.75 mag, keeps the curated name/position/magnitude, and attaches HIP, Bayer, Flamsteed, constellation, spectral type, B−V, distance, and proper motion; the matched HYG row is dropped, so aliases never duplicate a star. Unmatched HYG rows become their own records, named by proper name, then Bayer, then Flamsteed, then `HIP n`. The result is 8,863 records: 342 proper names, 1,266 Bayer designations, 2,478 Flamsteed designations, and 5,881 HIP-only entries. Search keys are precomputed once at load (`searchName`, `searchText`).

`lib/starColor.ts` converts B−V to an effective temperature (Ballesteros) and then a muted RGB; missing photometry stays neutral. `lib/constellationLines.ts` resolves the 88 Stellarium HIP polylines to catalog names, joining polylines with a repeated endpoint that the scene builder skips as a zero-length segment.

### 6.2 Horizon interpolation (`lib/horizon.ts`)

`getHorizonAltitude(azimuth, profile)`:

- Throws on a non-finite azimuth.
- Empty profile → `0` (clear horizon).
- Validates every point: finite azimuth, finite altitude, `0 ≤ altitude ≤ 90`; throws otherwise.
- Normalizes azimuths (negative / >360 accepted, wrapped), sorts ascending, rejects duplicate normalized azimuths.
- One point → that constant altitude; exact match → that value.
- Otherwise the two surrounding points are located with wraparound across 0°/360° (so 350° brackets between 315° and 0°). If their gap is at most **45°** (two half-sectors, which also matches the manual editor's 8-direction spacing), the result is **linear interpolation**. A wider gap is **not interpolated**: the higher neighbouring altitude is used so a sparse profile cannot understate the skyline. There is no extrapolation.
- `estimateHorizonAltitude` returns the altitude together with its `source` (`measured`, `interpolated`, `bounded`, `constant`, `none`), the bracketing points, the gap in degrees, and whether the value was conservatively bounded. Only `measured` corresponds to a stored observation; `getHorizonAltitude` returns the same number as before for UI and engines.

The profile is authoritative for both geometric blocking and score shaping.

### 6.3 Single-body visibility (`lib/visibility.ts`)

`analyzeHorizonVisibility(body, location, horizon, date = now, bortleClass = 6)` remains a focused diagnostic for one solar-system body, not the `/sky` ranking engine:

1. Get the body's alt/az; look up obstruction altitude at that azimuth.
2. **Hard gate:** if `altitude ≤ 0` → `visible:false, score:0`. If the body does not clear the obstruction → same. Reasons are attached in both cases.
3. `clearance = altitude − obstructionAltitude`; `clearanceFactor = 0.5 + 0.5 · clamp(clearance / 15, 0, 1)` (clearance improves quality but not geometric visibility).
4. Per-object profile from `objectProfiles` (keyed by `Astronomy.Body` name, falling back to `stars`): `altitudeFactor = clamp((altitude − minimumUsefulAltitude) / max(30 − minimumUsefulAltitude, 1), 0, 1)`.
5. Darkness comes from `getSunConditions` (the single twilight implementation): Sun ≥ 0° → `0.15`; ≤ −18° → `1`; in between → `0.15 + (|sunAlt| / 18) · 0.85`. The twilight label supplies the reason.
6. Light pollution: `base = 1 − ((bortleClass − 1) / 8) · 0.8` (1 → 1.0, 5 → 0.6, 9 → 0.2); adjusted per object `1 − (1 − base) · lightPollutionSensitivity`. The Sun ignores it.
7. `score = round(100 · altitudeFactor · darknessFactor · lightPollutionFactor · clearanceFactor)`; a qualitative reason is added at ≥70 / ≥35 / below.
8. Extra reasons: "low in the sky" below 10°, "narrowly clears the horizon" when clearance < 5°.

Note: `visible: true` only means "not geometrically blocked"; the score can still be near zero (e.g. daylight or heavy light pollution). This helper does not include weather, Moon, equipment, surface brightness, or transit. `/test-astronomy` uses it; `/sky` does not.

### 6.4 Recommendation report (`lib/recommendations.ts` + `lib/recommendationModel.ts`)

`evaluateObservingReport(objects, location, horizon, date, bortleClass, options)` is the single source of scores, explanations, conditions, transit data, and equipment context. `getObservingRecommendations` is a backwards-compatible wrapper that filters the same report to observable targets and sorts by score; `evaluateObservingTargets` returns the unfiltered array.

One call:

1. Positions every catalog object once through `getCatalogPositions`.
2. Computes Sun, Moon, and weather assessments once.
3. Resolves the selected representative telescope/eyepiece (or the naked-eye/no-equipment state).
4. For each object: reads the horizon obstruction at its azimuth, computes object-dependent Moon interference and equipment suitability, then calls `assessTarget`.
5. Computes the next transit and rising/setting/near-transit motion. Solar-system transits use `SearchHourAngle`; fixed objects use local sidereal time and a `1.00273790935` sidereal-to-solar conversion.

The overall index is multiplicative and documented in code:

`100 × geometric × position × sky × light-pollution × moon × equipment`

It is a comparative observing heuristic, **not** a probability of detection and not a measurement of sky brightness.

| Category | Factor |
| --- | --- |
| Geometric | Hard `0` below the mathematical horizon or at/below the measured obstruction. Otherwise `0.15–0.7` when clearance < 5° or altitude is below the object type's preferred minimum, and `0.85–1` when favorably placed, where the bonus grows over 45° above that minimum. Altitude is not penalized twice: the airmass term owns the height penalty. Status is `below-horizon`, `blocked`, `low`, or `favorable`. |
| Position | `1 − (1 − airmassFactor) · conditionSensitivity`, where `airmassFactor = clamp(1 − 0.18·(airmass − 1), 0.5, 1)` from Kasten–Young relative airmass. One extra airmass costs about 0.2 mag, so a bright target keeps most of its score low in the sky while a diffuse object does not. |
| Sky | `clamp((1 − (1 − sun.darknessFactor) · conditionSensitivity) × weather.factor, 0.02, 1)`. Twilight is therefore not object-blind: the Moon and bright planets stay usable in civil twilight while a faint galaxy collapses. Weather is a soft product of cloud, humidity, wind, and model-visibility terms; missing weather contributes `1` and an explicit limitation. |
| Light pollution | `1 − (1 − Bortle base) × sensitivity`, where sensitivity comes from the object or its profile. Diffuse galaxies and nebulae get an additional `1 − 0.45·clamp((SB − 21)/2.5, 0, 1)` from their derived mean surface brightness, floored at 0.05; star clusters are exempt because their light resolves into stars. Apparent magnitude alone is not used for deep-sky visibility. |
| Moon | `1 − 0.8 · illumination · sensitivity · max(0, 1 − separation/120) · (0.35 + 0.65·clamp(Moon altitude/40, 0, 1))`, floored at 0.2. Sensitivity is galaxy 0.9, nebula 0.85, cluster 0.55, star 0.25, planet 0.15, Moon 0. No penalty when the Moon is below the horizon, effectively new, or is the target. |
| Equipment | Product of aperture, estimated true-field framing, and magnification suitability, floored at 0.1. Uses the selected representative telescope + eyepiece; unavailable equipment contributes `1`, a `null` equipment category score, and an explicit "not included" limitation. Kept separate from geometric visibility. |

`conditionSensitivity` is `0.3 + 0.7 × lightPollutionSensitivity` (object value, else its profile), so every environment penalty still costs something and faint extended objects remain fully sensitive. Splitting it out is what keeps a clear dark night, a 40–70° altitude, and a matched eyepiece in the 80–100 band instead of compressing every ordinary view into the low twenties.

Category scores in the UI are rounded percentages of each factor. Each result also carries `scoreContributions`: the same six factors in the order the model applies them, with the points each one removed from what was still available. The rows reconcile exactly with the displayed index (`Σ pointsRemoved = 100 − score`) and are `null` when the solar safety override zeroes the index outside the factor chain. `RecommendationCard` shows the points beside each factor bar. The overall index maps to `excellent` ≥75, `good` ≥55, `fair` ≥35, `poor` >0, and `unobservable` at 0. The Sun above the horizon is forced to 0 with a certified-filter safety warning. Every result carries generated positive factors, limitations, a main limitation, a one-sentence explanation, and a `safetyWarning` when applicable.

`buildRecommendationCategories` groups the same results into best now (favorable), planetary/lunar, deep-sky, best for the selected telescope, upcoming/unobservable, and blocked/poorly positioned. Categories are omitted when empty rather than padded with unsuitable objects.

#### Planning sweep (`lib/observingWindows.ts`)

`buildObservingWindows(objects, location, horizon, from, bortleClass, options)` samples the next six hours at ten-minute steps (both configurable) and calls the same `assessTarget` at each sample, with the Sun and Moon recomputed per sample and Bortle held constant. Weather comes from `options.weatherAt(time)` when supplied and otherwise falls back to the current conditions. It returns the best contiguous usable run per object: start, end, peak time, peak altitude/azimuth, peak score, duration, cloud cover at the peak, and whether the run starts now. A missing position creates an unusable sample so two visibility runs are never merged. This is a time sweep, not a second scoring model; the UI labels windows approximate and does not treat them as a weather forecast.

The `/sky` preview scrubber (`components/recommendations/TimePreviewControl.tsx`) moves the dashboard's reference time up to six hours ahead in ten-minute steps. It does not add a second model: the page passes the previewed time to the same `evaluateObservingReport` and `buildObservingWindows`, so positions, Sun, Moon, and the sweep all follow. Weather for the previewed hour comes from `getHourlyWeatherAt`; when the grid does not cover it, current conditions are held and the panel and footer say so.

`lib/hourlyWeather.ts` parses the Open-Meteo hourly payload (`parseHourlyWeather`), reads its offset-free timestamps as UTC (`parseUtcHour`), and borrows the nearest hour within 90 minutes (`getHourlyWeatherAt`). Rows missing a required value are skipped rather than filled in, and times outside the grid return `null` so the sweep falls back to current conditions instead of extrapolating. `hooks/useHourlyWeather.ts` fetches two days of hourly values, aborts stale requests, keeps the last good grid during a refresh, and clears it when the location changes.

#### Saved observing list (`lib/observingList.ts`)

`parseSavedTargets` validates a stored array against the catalog ids, dropping unknown ids, duplicates, and malformed entries, and caps the list at 50. `toggleSavedTarget` adds to the front or removes, evicting the oldest entry when full. `hooks/useSavedTargets.ts` keeps the list in `localStorage` through `useSyncExternalStore`, so the server render is an empty list, hydration stays consistent, and other tabs update through the `storage` event. Only ids and save timestamps are stored; the `/sky` saved section resolves them against the current report, so status and scores are never stale.

#### Session planner (`lib/sessionPlanner.ts`)

`buildSessionPlan(objects, location, horizon, start, end, bortleClass, options)` samples the session at ten-minute steps, calling `assessTarget` per sample with the Sun, Moon, and hourly weather. A sample is usable only when the model says the target is observable, it is at or above `minAltitude`, and the Sun is below civil twilight. Each target gets its best contiguous window, first/last times above the horizon and above the minimum altitude, and a peak. The scheduler then walks forward from the session start, preferring targets whose window closes soonest, and assigns blocks of at most `blockMinutes`. Reasons are generated from the sampled data (window closing, near peak, best available). `/plan` renders the schedule, an altitude/obstruction timeline with twilight bands, manual reordering, and an in-memory session mode; nothing is persisted yet.

#### Sky events (`lib/astronomyEvents.ts`)

`buildEventCalendar(location, from, { months, horizon, weatherAt })` returns one time-sorted list for the next twelve months:

- **Meteor showers** come from a static catalog of eleven major annual showers (peak date, idealized ZHR, J2000 radiant, parent body, active range). For each year in range, the evaluator samples the peak night hourly, keeps only dark hours (Sun ≤ −12°), and chooses the hour that maximizes radiant altitude with the least Moon and cloud interference. ZHR is labelled idealized, never as a local count.
- **Lunar eclipses** are stepped with `SearchLunarEclipse`/`NextLunarEclipse`. Altitude is checked at peak and at the ends of the penumbral phase, so an eclipse that rises or sets during the event is reported as partially visible instead of hidden.
- **Solar eclipses** use `SearchLocalSolarEclipse`/`NextLocalSolarEclipse`, which are already location-specific. Altitude is recomputed at maximum, partial begin, and partial end for the same reason. Every solar event carries a certified-filter warning.
- **Oppositions** use `SearchRelativeLongitude(body, 0, date)` for Mars, Jupiter, and Saturn. **Conjunctions** sample the pairwise angular separation daily for five planets, refine each local minimum with a ternary search, and keep minima under 5°. **Greatest elongations** come from `SearchMaxElongation` for Mercury and Venus.

All altitudes are reduced by `getHorizonAltitude` when a measured profile is supplied, so "visible" means above the user's actual skyline. Ratings combine altitude, Moon illumination/separation (for showers), and cloud cover when the hourly forecast covers the event; missing weather is omitted rather than guessed. Times are formatted in the device time zone, matching the rest of the app.

#### Planetary observation (`lib/planetaryObservation.ts`)

`getPlanetSnapshot(planet, location, date, horizon, cloudCover)` computes one planet's current state from astronomy-engine: geocentric distance and phase from `Illumination`, J2000 position reduced by the measured horizon, elongation, and the rise, transit, and set for the local day (`SearchRiseSet`, `SearchHourAngle`). Apparent angular diameter uses the published equatorial radius and `2r / (d · AU)`, not a hard-coded value. Phase names combine the illuminated fraction with morning/evening visibility so inner-planet crescents are labelled waxing or waning; outer planets read as full. The phase disc is a schematic SVG built from the fraction.

`buildPlanetaryEquipmentAdvice` prefers the active saved setup (`ObservingGear`): magnification, true field, exit pupil, planet share of the field, and a useful magnification range of roughly 0.8–2× the aperture in millimetres (capped at 400×). Without an active setup it falls back to the representative telescope and eyepiece profiles. A setup with a telescope but no eyepiece (or the reverse) is explained as such rather than filled in from another profile, and missing equipment produces an explicit prompt, never a fabricated setup. Notes explain low/high power, an overfilled or tiny disc, Saturn's ring tilt, and twilight for Mercury and Venus. The page also lists upcoming opposition/conjunction/elongation events for the selected planet.

#### Satellite passes (`lib/satellitePasses.ts`)

`parseTleRecord` validates the mirror's JSON, checks that the two lines carry the same catalog number, and derives the epoch from TLE columns 19–32 rather than trusting a display date. `createSatRec` runs `twoline2satrec` and rejects a non-zero SGP4 error. `predictPasses` samples the next N days at one-minute steps, detects horizon crossings, refines each peak with ten-second samples, and drops a pass that has not set by the window end so it cannot report an edge value as a peak. Visibility requires the peak to clear 10°, the satellite to be outside a cylindrical Earth-shadow model, and the observer's Sun to be below −6°; otherwise the pass is returned with the reason it is not visible. The page sweeps from the start of the local day so the prediction is stable, then `filterUpcomingPasses` drops passes that have already ended, so an evening view never labels a morning pass "next visible". TLE accuracy degrades with age, so the page always shows the epoch and age. The browser fetches each catalog number from `https://tle.ivanstanojevic.me/api/tle/<id>` and caches the element sets for six hours.

#### Observation journal (`lib/observationJournal.ts`)

Records are self-contained snapshots: the object name and type, telescope and eyepiece names, and conditions are copied at save time, so history stays readable if the catalog or equipment list changes. `parseObservations` validates stored records against the catalog and drops unknown, duplicate, or malformed entries; `filterObservations` handles text, category, equipment, date, and located filters; `computeJournalStats` derives totals, unique objects, sessions, success rate, most-observed object, most-used telescope, and category/month counts from recorded observations only. `hooks/useObservationJournal.ts` persists the list in localStorage through `useSyncExternalStore`; a failed write keeps the previous records and surfaces an error. Sketches are canvas JPEG data URLs stored inside the record. The journal is local-first: records never leave the device, and JSON export is the backup path.

**Weather** is evaluated inside the report, not multiplied in the page. `useCurrentWeather` requests `visibility`, aborts stale requests with a request counter, and clears a failed reading. A weather failure therefore leaves astronomical results running with a visible "unavailable" explanation.

### 6.5 Light pollution and object profiles

- `getLightPollutionFactor({ bortleClass })` validates an **integer** 1–9 (throws otherwise) and returns the `base` factor above. Tests pin 1 → 1, 5 → 0.6, 9 → 0.2.
- `objectProfiles` holds `Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, stars, galaxy, nebula, cluster`, each with a catalog magnitude, a `minimumUsefulAltitude` (5–25°), and a `lightPollutionSensitivity` (0 for the Sun → 1 for galaxies). Uranus and Neptune use the `minimumUsefulAltitude` of 25° that their low surface brightness needs, so they rank as reachable only when high in a dark sky.

### 6.6 2D sky chart (removed in Phase A)

The SVG azimuthal-equidistant chart (`components/SkyMap.tsx`) and its altitude strip were deleted. `/sky` is now the full-sphere Three.js planetarium; there is no 2D fallback. The shared scene model (`lib/skyScene.ts`) and the astronomy layer that fed the chart still feed the dome, so the catalog, refraction, and horizon logic did not change. See the Phase 17 notes for the replacement rendering.

### 6.7 Weather (`hooks/useCurrentWeather.ts`, `components/WeatherPanel.tsx`)

- Fetches `https://api.open-meteo.com/v1/forecast` with `current=temperature_2m,relative_humidity_2m,cloud_cover,wind_speed_10m,weather_code,visibility`, `timezone=auto`, for the current coordinates.
- Strict runtime validation: every expected field must be present with the right type, otherwise it throws "incomplete data".
- Aborts in-flight requests on coordinate change/unmount, ignores `AbortError`, polls every 10 minutes, and guards against stale responses with a request-id counter so an older response cannot overwrite newer coordinates. A location change clears the previous reading immediately; a scheduled refresh keeps the last good reading until the new one succeeds. Exposes `{ weather, loading, error, lastUpdated }`.
- `WeatherPanel` maps WMO weather codes to labels and renders temperature, cloud cover, humidity, wind, provider time, and retrieval time. It always states that cloud cover is a model forecast, not an on-site measurement.

---

## 7. The 360° horizon scanner (`components/HorizonScanner.tsx`, `lib/skySegmentation.ts`, `lib/cameraCalibration.ts`)

This is the most complex subsystem and the heart of the product's differentiator: *measure the actual skyline instead of asking the user to guess*.

### 7.1 Guided capture

- The circle is divided into **24 sectors of 15°**; sector centre = `sector · 15 + 7.5`. A full scan requires all 24; a targeted rescan (§7.8) requires only its selected sectors.
- `Start 360° scan` requests camera (`facingMode: environment`, ideal 1280×720) and orientation permission in parallel; on iOS it calls `DeviceOrientationEvent.requestPermission()`. If either fails, the camera is stopped and an actionable error is shown.
- Heading comes from `webkitCompassHeading` (source `"compass"`) when available, else `360 − alpha` when `event.absolute` (source `"estimated"`), else nothing (capture is blocked until a heading exists). `beta`/`gamma` are recorded as raw pitch/roll and also resolved into `cameraPitchDegrees` for calibrated altitude conversion.
- Auto-capture: when the heading has been stable within **4°** for **700 ms**, the sector is missing or flagged (see §7.2), and it matches an explicitly selected sector (if any), a frame is captured — at most once per visit to that sector. A user can always tap **Capture this direction**.
- Capture copies the video into a **640×360** canvas with centre-crop to 16:9 and encodes JPEG at quality **0.7** as a data URL. Each frame stores `azimuth`, raw `pitch`/`roll` (device beta/gamma), `cameraPitchDegrees` (the optical-axis elevation derived from them), `imageDataUrl`, `capturedAt` (ISO), `headingSource`, and later `obstruction`, `calibratedAltitude`, and `quality`.
- Frames are kept in a `Map<sector, frame>` ref; a newer capture in the same sector replaces the old one (and the stale analysis result is discarded by comparing `capturedAt`).
- A live compass card renders direction + degrees with a rotating ring, and a technical `<details>` exposes heading, camera pitch, and roll. The 24-sector grid is colour-coded: blue = analyzing, green = usable detection or open sky, amber = uncertain, orange = low capture quality, red = failed detection, outlined = missing; the guided target has a blue ring.

### 7.2 Guided priorities (Phase 4)

`lib/scanGuidance.ts` is a pure module that decides which direction the observer should tackle next. It assesses all 24 sector centres from the current frames:

- **Priority tiers:** missing capture and failed detection = 4 (no usable measurement), uncertain detection = 2, low capture quality = 1 (`quality.status === "poor"` or `recaptureRecommended`), and pending analysis / usable capture = 0. A frame without an obstruction result is pending and is never classified as an issue.
- **Target selection:** an explicitly selected sector always wins. Otherwise the highest issue tier is chosen; if the current sector is in that tier it is kept (no need to move), else the nearest member of the tier **clockwise** from the current heading is chosen, with the lowest sector index as the deterministic fallback when there is no heading. Clockwise distance wraps across north.
- **Auto-recapture:** the same stable-heading rule applies to flagged sectors, not just missing ones. A frame captured during the current visit to a sector suppresses another automatic capture (its `capturedAt` is at or after the sector entry time), so late analysis finishing while the phone is still held cannot cause a loop. Rebuilding requires leaving and re-entering the sector. Manual capture is always available.
- **Surfacing:** the guidance card shows the next target, its reason, the clockwise distance, and a clickable list of every flagged sector with counts (`missing · failed · uncertain · low quality`). The sector grid distinguishes low-quality captures in orange and rings the guided target. Selecting a chip or grid sector sets an explicit target; “Return to automatic guidance” clears it.
- **Advisory contract:** flags never block capture, finishing, or saving. All 24 sectors are still required to finish, but uncertain or low-quality results do not; the review step is where the observer decides what to accept.

The module has no React/DOM dependency and is covered by `lib/scanGuidance.test.ts` (classification, wraparound, tiers, current-sector preference, pending suppression, deterministic fallbacks).

### 7.3 Capture validation (Phase 1)

Every analyzed capture is scored by `lib/captureQuality.ts`. The score is a heuristic confidence aid, not a calibrated probability:

- **Heading stability (20%)** — from the last 1 s of `deviceorientation` samples: maximum heading deviation from the latest sample (1 at ≤5°, 0 at ≥25°), maximum heading rate (1 at ≤12°/s, 0 at ≥80°/s), and pitch/roll range (1 at ≤5°, 0 at ≥30°). Fewer than two recent samples yields 0.5 plus an explicit "hold steady" warning rather than pretending the capture was stable.
- **Orientation (10%)** — how far the camera is from pointing at the horizon. Upright portrait (pitch ≈ ±90°) and upright landscape (pitch ≈ 0° with `|roll| ≥ 45°`) both score 1; a phone lying flat scores 0. Missing tilt data yields 0.5 and a warning.
- **Exposure (15%)** — mean luminance (full marks ≥18/255, zero ≤3) combined with the clipped-pixel fraction (full marks ≤5%, zero ≥50%). The threshold is deliberately tolerant of dim dusk scenes; it rejects frames with almost no signal or blown highlights.
- **Sharpness (20%)** — mean absolute Laplacian on a 240×135 downscale (1 at ≥1.8, 0 at ≤0.25). Soft or motion-blurred frames trigger a recapture suggestion.
- **Skyline detection (35%)** — the fused detection outcome: `detected` and `open-sky` contribute 0.6→1.0 across confidence, `uncertain` contributes 0.3→0.6, and `failed` contributes 0 and forces the capture to `poor` with its score capped at 40. Heuristic-only results are multiplied by 0.9; SegFormer and hybrid results are not.

The weighted score maps to `good` (≥75), `fair` (≥50), `poor` (<50). A frame stores `quality` with factor values, human-readable `issues`, and `recaptureRecommended` when poor. Image metrics are measured on the already-cropped 640×360 capture canvas (downsampled to 240×135, no second camera pass); motion and orientation are snapshotted at shutter time; the detection factor and final score are attached when the background analysis finishes. The scanner shows the score and factor breakdown per analyzed sector, a good/fair/poor count, a "Recapture" marker on poor sectors, and the same quality line in the review list.

Poor captures are advisory: they do not block finishing the sweep or saving reviewed measurements, because night skylines can legitimately score badly on exposure/sharpness, and only observer-reviewed altitudes are merged into the profile.

### 7.4 Camera and sensor calibration (Phase 3)

Physical horizon altitudes require `lib/cameraCalibration.ts`; the scanner never assumes a field of view.

- **Sensor attitude:** the rear camera looks along the device's −z axis. Rotating the device frame (`Z-X'-Y''` Euler angles alpha/beta/gamma) into the world frame gives the optical axis an upward component of `−cos(beta)·cos(gamma)`, so its elevation is `asin(−cosβ·cosγ)`. This needs only beta and gamma and is valid in portrait and landscape; the compass heading is irrelevant to altitude. `cameraPitchFromDeviceOrientation` returns null for missing/implausible readings.
- **Calibration procedure** (`CameraCalibrationPanel`): from a clear true horizon in daylight, the observer records three references while keeping roll within 8°:
  1. **Centre (50%)** — the true horizon is centred, so the camera's true pitch is 0° and the sensor offset is `−reading`.
  2. **Upper (20%)** — the horizon is on the upper line. With the centre pitch known, the pinhole relation `pitch = atan(2·v·tan(fov/2))` gives the vertical FOV of the 16:9 capture frame. The phone must change pitch by at least 2° and the solved FOV must fall in 10–120°.
  3. **Lower (80%)** — verification reference. The fitted model predicts the sensor reading there; an error above 8° rejects the calibration. The measured error is stored.
- **Storage:** `CameraCalibration` v1 (`verticalFovDegrees`, `pitchOffsetDegrees`, `verificationErrorDegrees`, `captureAspectRatio: 16/9`, timestamp) lives in `localStorage["astrolens-camera-calibration"]` via `useCameraCalibration` (`useSyncExternalStore`, so SSR/hydration agree). `parseCameraCalibration` rejects unknown versions, out-of-range fields, unparseable dates, and a changed capture aspect ratio.
- **Altitude conversion:** after fusion, `calibratedSkylineAltitude` applies the stored pitch offset to the capture's camera pitch, converts the median skyline row with a tangent projection (not degrees per pixel), and returns a signed physical altitude plus the 0–90° value for a horizon profile. Open sky, failed detection, missing calibration/attitude return `null`; uncertain detections keep an altitude with a larger uncertainty.
- **Uncertainty:** `hypot` of a 1.5° sensor term, half the verification error (2.5° when no verification ran), half the p75–p25 boundary spread in degrees, a roll term, and 3° for `uncertain` detections, clamped to 0.5–25°. This is an estimate, not a statistical confidence interval.
- **Limitations:** pinhole lens with no distortion; a visible true horizon for all three references; linear tilt sensor; level roll enforced at reference time; the solved FOV is the 16:9 centre crop's FOV, not the sensor's full FOV. Calibration is per device/browser and must be repeated if the camera lens or capture framing changes.

### 7.5 Analysis pipeline (decoupled from capture)

- Capturing pushes `{sector, frame, generation, conditions, calibration}` onto an in-memory queue and returns immediately; a single async worker drains it, so the sweep never waits for inference. The calibration snapshot is taken at capture time so a later recalibration cannot rewrite earlier results.
- ONNX Runtime's WASM backend defaults to running model initialization and inference on the main thread, which froze the scanner for ~2.7 s per frame when SegFormer first loaded. `lib/skySegmentation.ts` therefore enables `env.backends.onnx.wasm.proxy` once, before the pipeline is created, so that work happens in ORT's proxy worker.   Measured on the 5-photo benchmark, the worst main-thread block fell from 2.9 s to ~0.25 s and a real 24-sector sweep captured all sectors in one pass instead of missing six; segmentation results were unchanged. If `Worker` is unavailable the setting is skipped and inference falls back to the main thread.
- The runtime is a separate, on-demand chunk: `@huggingface/transformers` plus ONNX Runtime is ~530 KB of JavaScript, and a static import from the scanner put it in the initial bundle of **every** route (the identical chunk set was downloaded by `/`, `/sky`, and `/settings`). `components/HorizonScanner.tsx` therefore imports `@/lib/skySegmentation` through `loadSegmentationModule()` — a module-scoped promise so the import happens once — and reads the download state from the dependency-free `lib/segmentationStatus.ts`. Measured in the production build: first-load route JavaScript fell from **1,413 KB to 883 KB**, and the 530 KB model chunk only arrives after the scanner scrolls into view.
- The download is observable: `lib/segmentationStatus.ts` exposes `getSegmentationModelStatus`/`subscribeToSegmentationModelStatus` with the states `idle` → `loading` (aggregate `progress_total` percent across every model file) → `ready`, or `error` with the failure message. The scanner renders this above the preview via `useSyncExternalStore`, showing an indeterminate bar until the first byte count arrives, and preloads the model once an `IntersectionObserver` reports that the scanner is within 200 px of the viewport, so the download runs while the observer reads the instructions rather than during the first capture. A failed load is reported but never stops the sweep: the heuristic detector still runs, the sector keeps its result, and the next capture retries the download. The error state also offers an explicit **Retry download** button; a manual retry re-enables the proxy worker first, because the failure may have been the network rather than the worker, and otherwise the session would be stuck on the slower main-thread path.
- A `scanGenerationRef` counter invalidates all queued/returned work on restart, cancel, or unmount; a worker result is only applied if the generation matches **and** the frame is still the sector's latest.
- Both detectors run **in parallel** for every frame: SegFormer segmentation and the colour heuristic. Their candidates are fused by `lib/skylineDetection.ts` into one result with an explicit outcome.
- **SegFormer candidate:** `lib/skySegmentation.ts` resizes the image to at most **512 px** on the long side (JPEG 0.85), lazily loads `pipeline("image-segmentation", "Xenova/segformer-b2-finetuned-ade-512-512")` once (retrying after a failed load by clearing the cached promise), finds the result labelled `"sky"`, thresholds the mask at >127, and records the first sky→foreground transition every second column. The candidate uses the **median** boundary position (rejecting branch, antenna, and stray-mask outliers), with confidence equal to the share of columns that produced a boundary. No boundary points plus ≥90% sky coverage is open sky; no points otherwise is uncertain.
- **Heuristic candidate:** four sky rules (blue, bright neutral, pale blue, warm sunset), every second column, three consecutive non-sky rows required for an edge, ≥15% of columns required for a confident boundary, and ±2-column median smoothing. It also measures overall sky coverage and all-sky columns:
  - ≥85% all-sky columns or ≥97% sky coverage → open sky;
  - <1% sky coverage (near-black frame or a completely obstructed view) → uncertain, never a fabricated 100% obstruction;
  - a boundary leaving ≤2% obstruction at high confidence → open sky;
  - otherwise ≥60% confidence → detected, below that → uncertain.
- **Fusion rules:** both failed → failed; both open sky → open sky (confidence +5); both detected within **12 percentage points** → hybrid detected, confidence-weighted boundary, +8 confidence; 12–25 points apart → stronger candidate with −10 confidence (uncertain if it falls below 60); more than 25 points apart, or open sky versus a meaningful detected obstruction, → uncertain; one usable candidate with the other uncertain or failed → the usable candidate. A failed detector is never promoted to open sky on its own.
- **Outcomes:** `detected`, `open-sky`, `uncertain`, `failed`. Open sky is a valid result (0% obstruction); uncertain keeps a best-effort estimate but is labelled as such; failed is displayed as "Detection failed", is excluded from the mean-obstruction statistic together with uncertain frames, and forces the capture-quality score down. `analyzeImagePixels` is exported so the Vitest benchmarks can exercise the heuristic without a DOM.

**Altitude invariant:** a detected boundary row has no physical meaning until calibration supplies a vertical FOV and a sensor pitch offset. `calibratedAltitude` is computed after fusion from the median row and is never invented for open sky or failed detection; uncalibrated scans keep image-relative percentages only.

### 7.6 Review and merge (Phase 5 — `HorizonScanReview.tsx`, `lib/horizonReview.ts`, `lib/horizonScanIntegration.ts`)

- A completed scan renders the review UI (`HorizonScanReview`) inside the "Completed scan" section of `/recommendations`; saving merges the measurements and clears the captured frames, discarding clears them without saving. Nothing is written to the horizon profile until the observer presses save.
- **Review flags** (`lib/horizonReview.ts`) mirror the scanner: `failed` and `no-analysis` first, then `uncertain`, then `low-quality`, then `uncalibrated` or `open-sky-unconfirmed`. A clean calibrated detection has no flag. Flags are about the capture, not the current input.
- **Decision state** per direction: blank (skip), a valid `0–90°` measurement, or invalid. Invalid input is surfaced first regardless of capture severity and blocks saving; blank flagged directions count as unresolved.
- **Ordering and filters:** cards sort by capture severity, then azimuth; the order deliberately ignores the current input so cards do not jump while typing. Invalid input is hoisted to the top. Filters are `Needs attention` (invalid + unresolved flagged), `Ready` (valid measurement), and `All`. Counts update live.
- **Suggestions:** a calibrated direction offers **Use this altitude** (the 0–90° profile value); open sky offers **Use 0°**. Bulk actions fill only blank rows: **Apply calibrated values** and **Mark open sky as 0°**. Explicitly entered values are never overwritten in bulk.
- **Save gate:** saving requires at least one valid measurement and zero invalid values. If flagged directions remain unresolved, the primary action opens a confirmation listing every one and switches to the attention filter; **Save and leave N unresolved** proceeds, **Back to review** returns. Flags are advisory, not a hard block.
- The review card shows detection outcome, skyline row, confidence, capture quality, and (when calibrated) altitude ± uncertainty, vertical FOV, and camera pitch. The `Use this altitude` action fills the input with `obstructionAltitudeDegrees`; the observer still has to save.
- When the stored profile already has a measurement within 7.5° of the capture (`findComparableMeasurement`), the card shows its altitude and provenance. An entered value that differs by more than `max(2°, stored uncertainty + new uncertainty)` is flagged as a possible environment change; a difference inside that threshold is explicitly reported as not flagged. Leaving the direction blank keeps the stored measurement, so a rescan can touch only the directions that actually need it.
- `mergeReviewedHorizonMeasurements(current, measurements, reviewedAt)` filters to finite azimuth/altitude with altitude ∈ [0, 90], drops existing points within **7.5°** of a new measurement, appends normalized new points, and sorts by azimuth. Each accepted point records `{method: "scan", measuredAt: capturedAt, reviewed: true, quality?, uncertaintyDegrees?}`; the uncertainty combines the calibration estimate with a capture-quality penalty (fair +1°, poor +3°) in quadrature, and is omitted when the frame was uncalibrated. Unresolved directions keep their existing values and provenance.
- The manual editor uses `mergeManualHorizonMeasurement`, which records one `{method: "manual", reviewed: true}` point and preserves every other stored point — editing one direction after a scan no longer collapses the profile to eight interpolated directions.
- The 0° floor matters: `getHorizonAltitude` throws on altitudes below 0°, and the context loader drops them on reload, so reviewed values are constrained to the same range as every other horizon point.

### 7.7 Accuracy benchmark (Phase 6 — `/accuracy`, `lib/horizonAccuracy.ts`)

Everything above improves capture and integration; nothing yet says how close a detected skyline is to the real one. `/accuracy` scores the shipped pipeline against manually annotated photographs.

- **Framing:** every benchmark photo is cover-cropped into the same **640×360** frame the scanner captures (centre crop, `object-fit: cover` geometry) before detection, so annotation percentages and detection percentages describe the same image. Annotations and detected boundaries are both stored as `{xPercent, yPercent}` points in percent of that frame, which makes a 640×360 frame and a 4000×2250 source directly comparable.
- **Dataset:** `public/test-images/accuracy-dataset.json` (`version: 1`) lists `{id, file, condition, annotation, referenceAltitudeDegrees?, measuredAltitudeDegrees?, notes?}`. `parseAccuracyDataset` rejects unknown versions, duplicate ids, unknown conditions, out-of-range or unsorted points, annotations with fewer than two points, and an app altitude without a physical reference.
- **Annotation:** the page draws the cropped frame and lets the observer click the true skyline left to right (points snap into x order, Undo/Clear available). **Export dataset JSON** writes the merged manifest for committing; nothing is written to `localStorage`, so annotations must be exported before leaving the page.
- **Scoring** (`evaluateBoundaryAccuracy`): both boundaries are interpolated onto a 1% column grid (endpoints extended past the annotated range). It reports mean absolute error, 90th percentile, max, signed bias (positive = the scanner estimates lower than truth), and two area rates: **false obstruction** = annotated-sky area the detector marks as blocked ÷ annotated sky area, and **missed obstruction** = annotated-obstruction area the detector marks as sky ÷ annotated obstruction area. `open-sky` scores as a boundary at y = 100; `failed` and boundary-less results are failures, never open sky.
- **Aggregates** (`summarizeAccuracy`): pooled per-column errors across images for MAE/p90/max, unweighted mean per-image rates for false/missed obstruction and bias, and `failedImages / labeledImages` as the detection-failure rate. Unlabeled entries are listed but never scored.
- **Physical altitude** (`summarizeAltitudeAccuracy`): for entries carrying both a reference angle (inclinometer/survey) and the app reading for that direction, reports mean absolute error, p90, max, and signed bias in degrees — the pixel errors above say nothing about altitude accuracy.
- **Current state:** the manifest ships with the five existing photos, all **unlabeled**. No accuracy claim can be made until photographs are annotated; the benchmark exists so the first real numbers are reproducible rather than anecdotal.

### 7.8 Adaptive measurement and rescanning (Phase 7 — `lib/horizonMeasurements.ts`, `lib/horizonRescan.ts`)

Phase 5 could merge a scan into a profile, but a profile point was only `{azimuth, altitude}`. That lost how and when the value was obtained, made a whole-profile rescan the only way to update one direction, and gave no way to tell a real scenery change from measurement noise.

- **Provenance model.** `HorizonPoint.measurement` is optional: `{method: "manual" | "scan", measuredAt, reviewed, quality?, uncertaintyDegrees?}`. Scan saves record the capture time, quality, review acceptance, and uncertainty; manual edits record `manual`. A point without the block was stored before provenance existed and is shown as **unrecorded**, not treated as an error or promoted to a scan result. Interpolated values never receive the block.
- **Stored-profile validation.** `parseHorizonProfile` is the single loader validator: it drops points outside the azimuth/altitude ranges, normalizes azimuths, strips metadata that fails validation while keeping the measured altitude, and collapses duplicate azimuths (which would otherwise make `getHorizonAltitude` throw). The context provider uses it directly.
- **Uncertainty.** `combineUncertaintyDegrees` adds independent terms in quadrature, capped at **25°**. For scans it combines `calibratedAltitude.uncertaintyDegrees` with a capture-quality penalty (`good` 0°, `fair` 1°, `poor` 3°). An uncalibrated manual altitude has no recorded uncertainty, so the value stays `null` rather than claiming precision. The provenance summary shows the count by method and the median uncertainty.
- **Targeted rescan.** `HorizonMeasurementPanel` lists stored measurements grouped into 15° sectors (`listRescanTargets`). Selecting sectors mounts `HorizonScanner` with `targetSectors`: guidance and the attention list only consider those sectors, a capture outside them is refused, completion requires only them, and coverage reads against the selected count. Every unselected point is left alone. This also avoids 24 inferences when only one tree line moved.
- **Comparison and change flag.** `HorizonScanReview` receives the stored profile. A card whose direction already has a measurement (within 7.5°) shows the previous value and provenance; an entered value is compared with `compareHorizonMeasurement`, whose threshold is `max(2°, previous uncertainty + new uncertainty)`. A larger difference is badged as a possible change and must be accepted explicitly; a smaller one is reported as within tolerance. Nothing is overwritten without the observer saving.
- **Change detection stays manual.** There is no background monitoring, no scheduled rescan, no automatic profile update, and no classifier that attributes a change to construction, tree growth, or camera conditions. A rescan is the trigger and the observer is the reviewer. This is deliberate: the available signals (median skyline row, quality class, compass heading) cannot distinguish those causes, and silently rewriting a horizon would violate the product's measurement contract.
- **Resolution investigation (item 1).** The current pipeline localises each capture to its **15° sector** and reduces the frame to a median boundary row, so a sub-sector tree line cannot be attributed to a sub-sector azimuth from that capture. Supporting finer sampling would require a denser target grid, frame keys that are not sector IDs, review identities for several measurements per sector, and a completion rule based on local skyline variability. Variable density would also trade sweep time against detail for every photo. The decision is therefore to **defer variable resolution**, keep the uniform 15° sweep (plus targeted rescans), and prevent sparse profiles from pretending to have detail by using the wide-gap bound above and showing provenance in the editor. Revisit when `/accuracy` has enough labelled photos to show a sector where the median boundary misses a skyline change larger than the profile uncertainty.
- **Status.** Target selection, provenance merge, parsing, uncertainty, and comparison are unit-tested. The targeted sweep and the comparison UI have not yet been exercised on a physical device, and no rescan has been compared against a measured scenery change.

---

## 8. Application state and persistence

`context/ObservatoryContext.tsx` is the single source of truth shared by `/sky`, `/recommendations`, object pages, and settings. It is backed by `lib/appSettings.ts` and `hooks/useAppSettings.ts`:

- Scientific values: `location`, `horizon`, `bortleClass`, `telescopeId`, `eyepieceId`, `locationConfirmed`, plus setters, `confirmLocation()`, and `settingsLoaded`.
- Site profiles: `profiles`, `activeProfileId`, `defaultProfileId`, `activeProfile`, `addProfile`, `updateProfile`, `deleteProfile`, `setActiveProfile`, and `setDefaultProfile`. Each profile stores `{id, name, latitude, longitude, elevation, bortleClass, horizon, notes, timeZone?}`. Selecting a profile applies its coordinates, horizon, and Bortle class together; editing a horizon or Bortle value while a profile is active updates that profile only. Unsaved coordinates remain the working copy when no profile is active.
- Presentation values: `preferences` split into `planetarium`, `navigation`, `units`, and `accessibility`, with `updatePreferences(section, partial)`, `applyVisualPreset`, `resetPreferences`, and `resetAll`.
- `locationConfirmed` distinguishes the shipped New York default from a site the observer chose. It is persisted in the same record and only set by user-driven changes (Settings → Observatory, the intro, or the home setup prompt), never by the hydration read.
- Defaults: New York City `40.7128, −74.006, 10 m`, empty horizon, Bortle **6**, naked eye (`telescopeId: null`), 25 mm eyepiece, observer preset, 6.0 limiting magnitude, 75° field of view, manual navigation, light-years, normal text, no forced contrast or reduced motion.
- Storage: `localStorage["astrolens-settings-v2"]` with `version: 2`. Every field is validated independently, so one corrupt value does not wipe the rest. The active profile is authoritative for location, horizon, and Bortle class when present; `false` is the only value that leaves `locationConfirmed` unset.
- Migration: if the v2 key is absent, `migrateLegacySettings` reads `astrolens-observatory-settings` and `astrolens-saved-locations`, creates profiles from the saved list, attaches the old horizon only to the site that matches the old active coordinates, creates a `Current site` profile when that site was never saved, and writes the v2 key. The legacy keys are left untouched, so a bad migration cannot destroy the old record. A default profile is applied only when the v2 record has no active site.
- Storage failures are caught; the in-memory settings still apply. `useSyncExternalStore` keeps the server snapshot deterministic and hydrates from the stored record without a setState effect.

`components/LocationSelector.tsx` now edits the active profile: geolocation (`enableHighAccuracy`, 15 s timeout, 60 s max age), manual latitude/longitude/elevation entry with range guards and unit-aware elevation, named save, select, edit (name, notes, optional time zone), delete, and default. There is no separate saved-location array anymore; the old one exists only as a migration input.

`AppNavigation` renders four primary destinations (Home, Sky, Plan, Journal): a sticky top header with a settings icon from `md` up, and on phones a compact sticky top bar (app name, current coordinates, settings) plus a fixed four-item bottom tab bar with safe-area padding. Settings is not a tab; it is reached from either top bar.

Every page that reads the clock stores a `Date` in state and refreshes it on a 60-second interval so positions stay current without hydration mismatches (initial render is `null` → "Calculating…").

---

## 9. Routes

| Route | Type | Purpose |
| --- | --- | --- |
| `/` | client page | Tonight dashboard: condition chips, top three targets with their first limitation, next event, next visible ISS pass, quick actions |
| `/sky` | client page | 3D planetarium of the complete sphere with ranked recommendations, time preview, and planet strip. `?target=<id>` selects an object; `?planet=<id>` opens the planet sheet for a listed planet only (the Moon, the Sun, and unknown values open nothing and are dropped from the URL). Selection is read through `lib/urlState.ts` |
| `/plan` | client page | Three tabs: tonight's schedule, `?tab=events` calendar, `?tab=passes` satellite passes. The tab is in the URL but the views stay mounted lazily |
| `/journal` | client page | Observation history, statistics, saved objects, edit/delete, JSON export |
| `/settings` | client page | Observatory profiles, planetarium appearance, navigation, units, accessibility, preferences/reset, equipment, horizon calibration/scan/review/manual editing, diagnostics links |
| `/objects/[id]` | static generation + `await params`, `instant = false` | Object detail for every catalog id; unknown ids render the 404 page with a 404 status. The whole body depends on the id, so the segment opts out of instant-navigation validation instead of hiding the page behind a Suspense fallback |
| `/sky/3d` | redirect | Preserves `?target=` when forwarding to `/sky?target=…` for old deep links |
| `/planets`, `/events`, `/satellites`, `/recommendations`, `/telescopes` | redirect | Forward to the consolidated routes |
| `/test-astronomy` | client page | Fixed NYC + 8-point horizon, 5 bodies, live recalculating, Bortle selector, score bars and reasons |
| `/test-horizon` | client page | Runs SegFormer on the 5 `public/test-images` photos, overlays mask + extracted boundary, reports coverage/boundary counts/errors |
| `/accuracy` | client page | Phase 6 benchmark: annotate skylines, score the hybrid pipeline against them (MAE, p90, false/missed obstruction, failure rate), export the dataset/report JSON |

No route handlers, middleware, server actions, or data fetching on the server exist.

---

## 10. Tests and benchmarks

`vitest.config.ts`: node environment, `@` alias, only `lib/**/*.test.ts`. Current state: **56 files, 590 tests, all passing** (~2 s).

| File | Coverage |
| --- | --- |
| `lib/horizon.test.ts` | Exact lookup, interpolation, north wraparound, azimuth normalization, empty profile, invalid altitude rejection |
| `lib/lightPollution.test.ts` | 1/5/9 values, monotonicity, rejects 0/10/2.5 |
| `lib/visibility.test.ts` | Below-horizon zero score, 0–100 bounds, finite alt/az |
| `lib/observingConditions.test.ts` | Night/twilight darkness, weather monotonicity and missing-weather honesty, lunar position/phase/illumination, great-circle separation, object-dependent Moon interference, Kasten–Young airmass |
| `lib/targetMetadata.test.ts` | Published angular dimensions, derived mean surface brightness, extended-object classification, missing-size handling |
| `lib/equipment.test.ts` | Magnification/true-field math, aperture vs field trade-offs, eyepiece changes, missing equipment |
| `lib/recommendationModel.test.ts` | Hard below-horizon/blocked gates, low vs favorable placement, Bortle/surface-brightness effects, cloud-cover response, missing weather, Moon dependence, equipment changes, solar safety |
| `lib/catalogPositions.test.ts` | Solar-system vs deep-sky routing, full-catalog counts, coordinate/size ranges, no misrouting |
| `lib/starCatalog.test.ts` | Curated anchors, merged-catalog uniqueness, designation/alias resolution, HYG provenance and limit, search-key normalization |
| `lib/starField.test.ts` | Bulk positions vs an independent precession-plus-horizon path, proper-motion effect, full-catalog batch, invalid-input rejection |
| `lib/starColor.test.ts` | B−V → colour direction, solar near-white, muted saturation, missing photometry, clamping |
| `lib/constellationLines.test.ts` | 88 IAU patterns, unique names, HIP resolution, familiar patterns, source/licence |
| `lib/deepSkyCatalog.test.ts` | OpenNGC provenance, 96 imported Messier objects, no curated duplicates, coordinate/size/magnitude ranges, no coincident sky points, surface brightness |
| `lib/recommendations.test.ts` | Descending order, above-horizon only, non-empty reasons, empty catalog, whole-catalog report, weather/transit/equipment context, location/time/horizon changes, telescope-dependent ranking, missing weather, category construction |
| `lib/observingWindows.test.ts` | Six-hour window bounds, always-usable vs never-rises vs rising-later targets, blocking horizon, cloud-driven peak-score change, hourly-forecast peak shift and fallback, missing-weather cloud reporting, Sun safety exclusion, requested range/step, per-object map entries |
| `lib/hourlyWeather.test.ts` | UTC hour parsing (including offsets and malformed input), payload conversion with incomplete rows skipped, visibility unit conversion, nearest-hour lookup, tolerance cutoff, empty grid, provider behavior |
| `lib/observingList.test.ts` | Stored-list validation against the catalog, unknown/duplicate/malformed entries dropped, limit cap, toggle add/remove, oldest-entry eviction, input immutability |
| `lib/sessionPlanner.test.ts` | Scheduling an always-usable target, never-rises exclusion, minimum-altitude gating, chronological non-overlapping blocks, block length cap, sampling step, cloud-driven score change, daylight exclusion, session conditions |
| `lib/observationJournal.test.ts` | Stored-record validation against the catalog, malformed/duplicate/unknown entries dropped, sketch and Bortle sanitizing, timestamp normalization, newest-first sorting, text/type/equipment/date/located filters, statistics for totals, sessions, success rate, top object and telescope, categories, months |
| `lib/satellitePasses.test.ts` | TLE parsing and epoch validation, mismatched-line rejection, SGP4 look angles, chronological non-overlapping passes, rise/peak/set ordering, minimum-elevation filtering, visible-only-when-sunlit-and-dark invariant, TLE age |
| `lib/planetaryObservation.test.ts` | Planet catalog, angular-diameter scaling and ranges, phase labels including waxing/waning, phase-path geometry, snapshot altitude/phase/rise/transit/set, horizon reduction, Saturn ring tilt, equipment magnification/field/exit pupil, low-power notes, missing equipment |
| `lib/astronomyEvents.test.ts` | Meteor catalog validity and major showers, angular separation, twelve-month sort/range guarantees, Geminids/Perseids presence, radiant + ZHR facts, outer-planet oppositions, sub-5° conjunctions, solar-filter warnings, eclipse altitude reporting, blocked-horizon visibility, below-horizon rating invariants |
| `lib/horizon-synthetic.test.ts` | Synthetic images with known boundaries: flat, wave, step, slanted, narrow, buildings, clouds; plus open-sky, dark-frame, and no-sky classification |
| `lib/skylineDetection.test.ts` | Candidate fusion: agreement boost, moderate/severe disagreement, open-sky agreement, open sky vs obstruction, failed-never-open-sky, confidence clamping |
| `lib/horizon-benchmark.test.ts` | 1,000 seeded procedural skylines + 100 open-sky false-positive cases + a 16-case colour stress matrix; logs tables (detection rate, mean error px, false-positive rate) |
| `lib/captureQuality.test.ts` | Sharp vs blurred and black/white synthetic frames, stable/rotating/wraparound motion, missing history, orientation, detection-confidence weighting, factor and score bounds |
| `lib/cameraCalibration.test.ts` | Device-orientation pitch in portrait/landscape, pinhole row conversion, FOV/offset solve from reference readings, verification rejection, 0–90° clamping, uncertainty growth, calibration parsing/validation |
| `lib/scanGuidance.test.ts` | Sector issue classification, pending captures, 24-sector assessment/wraparound, clockwise distance, priority tiers, current-sector preference, explicit selection, deterministic fallbacks |
| `lib/horizonReview.test.ts` | Review flags, blank/valid/invalid parsing, stable priority ordering, filters, save summary, measurement extraction, bulk calibrated/open-sky fills |
| `lib/horizonAccuracy.test.ts` | Boundary interpolation/clamping, exact and offset scoring, false vs missed obstruction areas, open-sky and failed handling, pooled summary, failure rate, altitude error summary, dataset validation |
| `lib/horizonMeasurements.test.ts` | Quadrature uncertainty and its 25° cap, provenance parsing/validation, stored-profile parsing with metadata stripping and duplicate collapse, provenance summary and display strings |
| `lib/horizonScanIntegration.test.ts` | Scan merge provenance, 7.5° replacement boundary and sorting, manual merge preserving scan points, invalid-input rejection |
| `lib/horizonRescan.test.ts` | Sector grouping and centres, azimuth wraparound, nearest stored measurement, comparison thresholds and change flags |
| `lib/skyCoordinates.test.ts` | EUS cardinal vectors, zenith, radius scaling, alt/az round trips, pitch clamping, compass labels |

The benchmarks import `analyzeImagePixels` directly from the React component file, so that file must stay free of browser-only top-level side effects.

---

## 11. Known issues and unfinished work (verified)

1. **Seven empty 0-byte files** (`components/HorizonProfile.tsx`, `ObjectCard.tsx`, `RecommendationList.tsx`, `TelescopeSelector.tsx`, `VisibilityScore.tsx`, `data/constellations.ts`, `lib/weather.ts`) are committed placeholders; they are not imported and contain nothing. The real recommendation selector is `components/recommendations/TelescopeSelector.tsx`.
2. **Unused/duplicated helpers:** `lib/deepSky.ts` duplicates the fixed-coordinate positioning path; `types/astronomy.ts` still declares the older `WeatherConditions` and `VisibilityResult` shapes, which the current report does not use.
3. **Inconsistent visual theming:** `/sky`, `/recommendations`, `/test-horizon` use adaptive `dark:` variants; home, telescopes, test-astronomy are permanently dark slate.
4. **Scanner memory:** 24 JPEG data URLs plus masks are held in browser memory and are never persisted or uploaded; refresh/cancel discards the scan.
5. **Capture-quality thresholds are uncalibrated.** The motion, exposure, sharpness, and detection thresholds in `lib/captureQuality.ts` are heuristics tuned to the scanner's 240×135 analysis resolution and 1 s motion window. They are not device-calibrated and should be re-tuned from real captures (including night scenes) before being treated as a reliability guarantee.
6. **Open-sky and fusion thresholds are heuristics.** The ≥85% all-sky-column, ≥97% sky-coverage, 12-point agreement, and 25-point disagreement constants are tuned against synthetic scenes and the sample photos, not annotated real skylines. They need real-photograph validation, especially for clouds, night skies, and reflective buildings.
7. **Camera calibration is model-based, not device-verified.** It assumes a pinhole lens (no distortion), an accurate/linear tilt sensor, and a visible true horizon for all three references; roll is manually kept within 8°. The calibration applies only to the 16:9 capture crop on the device/browser where it was recorded. The altitude uncertainty is a heuristic combination of sensor, reference, spread, and roll terms, not a statistical interval. Real-phone validation is still required, and wide-angle/night captures will be less accurate.
8. **Guided priorities are deterministic but not observer-tested.** The tier order (missing/failed, then uncertain, then low quality) and clockwise nearest-target rule are unit-tested, but they have not been evaluated with real observers or against a device's compass noise. Automatic recapture can also replace a usable capture with a worse one, because it cannot know the new result in advance; it is limited to once per visit and remains advisory. Real-phone usability testing is still required.
9. **Scanner accuracy is only a preliminary figure.** Four of the five shipped photos now carry a boundary annotation (see below); `branches.jpg` is deliberately unlabeled because it looks up under a roof overhang and has almost no sky above the obstruction. The first measured run gives a pooled MAE of 20.3% of frame height and a p90 of 55.4% over 4 images, which is not a field-accuracy figure: the labels are a first pass, the set is 4 frames, and 3 of them put the skyline high in the frame (30–60%) where the scanner is not designed to work. Collecting roughly 100–200 labelled photos across clear/trees/buildings/mountains/cloudy/sunset/mixed conditions, shot with the horizon in the lower half, and comparing altitudes with an inclinometer, is still outstanding. Annotation now survives a reload: `lib/accuracyAnnotations.ts` keeps per-entry labels in `localStorage["astrolens-accuracy-annotations-v1"]` and `/accuracy` can import an exported dataset file, but only the exported JSON is reproducible for other people, so the workflow is annotate → export → commit.

   **Measured 2026-12-14** (headless Chrome, 390×844, SwiftShader, `/accuracy` → Run benchmark, reproducible across two runs):

   | frame | outcome | method | MAE | p90 | false obstruction | missed obstruction |
   | --- | --- | --- | --- | --- | --- | --- |
   | trees-buildings | detected | on-device-heuristic | 23.8% | 66.9% | 11.6% | 30.1% |
   | city-skyline | detected | hybrid (84%) | 31.0% | 78.5% | 1.6% | 61.8% |
   | sunset | detected | hybrid (76%) | 21.4% | 49.6% | 85.3% | 0.9% |
   | twilight | detected | hybrid (100%) | 5.0% | 8.1% | 4.7% | 7.7% |
   | pooled | — | — | 20.3% | 55.4% | 25.8% | 25.1% |

   The pooled bias is +5.5% (estimates sit below the annotated boundary). Three readings matter more than the pooled number: the low-skyline twilight frame scores 5.0% MAE, the city frame misses its tower and canopy tops, and the dark sunset frame marks 85% of annotated sky as obstruction. `trees-buildings` fell back to the colour heuristic alone (SegFormer returned no candidate), so its row is not a fusion result.

   Annotate with `scripts/accuracy-grid.mjs`: it writes the 640×360 cover crop with a 10% grid (`--halves` gives a 4× zoom per half) into `public/test-images/grid/`, so a point can be read in the same percentage frame the scorer uses. Thin antennae, chimneys and shoots are not annotated, which is one source of the error above.
10. **Review acceptance is manual and has no undo.** Saving merges accepted measurements and clears the scan frames; there is no in-app undo or revision history (the horizon can still be edited manually). The confirmation gate covers unresolved flags only; it cannot tell whether an accepted calibrated altitude is actually correct. The uncertainty shown is an estimate, and bulk actions still rely on the observer to inspect the resulting profile.
11. **Data-URL previews use `<img>` deliberately.** Three `@next/next/no-img-element` warnings remain for scanner-review thumbnails; `next/image` cannot optimize a base64 capture, so these are accepted rather than suppressed. All four former `react-hooks/set-state-in-effect` errors are gone: the versioned settings store (`hooks/useAppSettings.ts` + `lib/appSettings.ts`), the sky clock (`hooks/useNow.ts`), and camera calibration now read through `useSyncExternalStore` with deterministic server snapshots, so ESLint is clean and the CI lint job is blocking.
12. **Horizon resolution is fixed at 15°.** Each capture is localised to a sector and reduced to a median boundary row, so sub-sector skyline detail cannot be attributed to a sub-sector azimuth. Variable-density scanning was investigated and deliberately deferred (§7.8); the 45° interpolation bound and provenance display stop a sparse profile from implying detail it does not have. The targeted rescan has not been exercised on a device.
13. **Environment change detection is manual.** A rescan compares new estimates with stored ones and flags differences beyond the combined uncertainty, but there is no background monitoring or classification of the cause (construction, trees, camera conditions). Flagged changes are advisory and never auto-applied.
14. **The 3D sky is still partial.** The dome renders the dome, horizon ring, cardinal markers, a magnitude-scaled catalog star field, optional bright-star and constellation names, constellation lines, category-specific tappable objects, a continuous measured-horizon silhouette, layer/camera controls below the dome, a relative time preview, and an optional 30° altitude/azimuth grid. It has no time animation yet. The merged star catalog covers 8,863 stars to V ≤ 6.5 (plus two constellation-line endpoints); no missing stars are simulated. A render-only limiting-magnitude slider controls the drawn field, and the selected star is always drawn and labelled. Tapping a catalog object opens a compact in-dome details card with its altitude, azimuth, clear/blocked status, and a link to its full page; a drag that starts on a marker only looks around. Named catalog stars can be selected the same way by tapping their point within a 44 px-equivalent radius or their visible label; the card shows their V magnitude and omits the object-page link, and stars hidden by the measured silhouette cannot be picked through it. The time preview is not saved and does not change the observer profile. The silhouette is a sampled angular surface, not a 3D scan, and its uncertainty caps exist only at recorded directions. It has been verified in headless Chrome with SwiftShader, not on physical iOS/Android GPUs.
15. **The sphere includes the ground.** `buildSkyScene` and `buildCatalogTargets` keep both hemispheres; a sub-horizon filter must not come back. The renderer dims sub-horizon stars and targets behind a translucent lower-hemisphere veil, which is a visual floor, not measured terrain. Constellation lines may cross the horizon; names use only above-horizon members so a half-risen pattern does not get an underground label.
16. **Recommendation scores are comparative heuristics, not probabilities.** The weather factors use Open-Meteo model values rather than on-site sensors; transparency and atmospheric stability are represented only indirectly through cloud, humidity, wind, and visibility; object surface brightness is derived from published integrated magnitude and angular size for catalog galaxies, nebulae, and clusters and is unavailable for objects without reliable dimensions; telescope and eyepiece profiles are representative, and the 52° apparent field is illustrative. The Moon model is a documented heuristic, not a measured sky-brightness model. UI copy must keep the index, confidence language, and data provenance distinct, and must never present the score as a chance of detection.
17. **The 3D deep link is initial-state only.** `/sky/3d?target=<id>` selects a target that is present in the first built scene. A target below the mathematical horizon is not in `selectableTargets`, so the dome falls back to its default view; recommendation rows do not render a 3D link for below-horizon targets. Changing the URL query in place is not observed after mount.

18. **The star catalog is Hipparcos-depth, not Gaia-depth.** HYG v3.8 supplies 8,863 stars to V ≤ 6.5; there is no Gaia subset, no variability ephemeris, and no multiplicity modelling. HYG's `proper` column includes some unofficial double-star component names, but secondary components are excluded. The two line-star endpoints above the magnitude limit are deliberate so no IAU pattern breaks.
19. **Labels share one screen-space collision pass.** `resolveLabelCollisions` (`lib/labelCollision.ts`) projects every visible target, star, and constellation name at its real sprite size, then keeps a label only when its padded rectangle does not touch one already kept. The selected target and selected star are pinned and win against everything else; otherwise target names outrank star names, and star names outrank constellation names (brighter stars first). A dropped label is hidden and cannot be tapped, but it stays in the catalog and the scene, so nothing is deleted by decluttering. This is display-only: it does not move an object, change a magnitude limit, or claim overlap-free labelling for off-screen content. The magnitude/FOV thresholds still decide which labels are candidates.
20. **Constellation search is alias-based, and the lines are associations.** Typing a constellation name returns its catalog stars, brightest first; there is no constellation card, no boundary geometry, and no per-constellation object. The 88 Stellarium patterns are the conventional stick figures, not IAU area boundaries.
21. **Deep-sky magnitudes keep their published band.** OpenNGC supplies V for most objects and B for a few (e.g. M35); the app displays and derives surface brightness from that band rather than silently relabelling B as V. The derived mean surface brightness is an equivalent-uniform-ellipse average, not a peak value.
22. **Settings are browser-local and single-device.** There is no account, cloud sync, or cross-device merge. The v2 record is plain JSON so a future sync layer would not need to redesign the components, but none exists.
23. **Profiles are manually entered or geolocated; there is no city search.** A profile can carry an optional time-zone name, but it is informational: clock displays remain device-local and `TimeZoneNote` still warns about the difference.
24. **Unit coverage is display-only and not universal.** Star distance, angular size, elevation, telescope aperture, weather temperature, and wind speed honour the preference; catalog values and all calculations remain canonical. A few equipment explanation strings still say millimetres because that is the optical convention.
25. **Phase C UI was hydrated in headless Chrome, not exercised on a physical phone.** Settings and `/sky` render without a runtime error in SwiftShader, but profile switching, the seven-step intro, high contrast, large text, and touch-target sizing have not been manually reviewed on a device.

---

## 12. Conventions worth preserving

- **Units and angle conventions** are load-bearing: azimuth clockwise from North, altitude above the mathematical horizon, RA in hours, scores 0–100 integers.
- **`lib/` is pure and testable**; browser-only work (canvas, media, sensors) stays in components or `skySegmentation.ts` (which is client-only by nature).
- Validation is defensive at boundaries: localStorage reads, API responses, model output, and user numeric input are all range-checked; invalid horizon data throws rather than silently scoring wrong. The same applies to calibration: unknown versions, implausible FOV/offset, and a changed capture aspect ratio are rejected.
- **No physical altitude without calibration.** Keep image-relative percentages and physical altitudes visibly distinct; never promote detector output or a fixed FOV to a horizon value. Failed detection stays unknown, even when a camera is calibrated.
- Page-level work is client-rendered; server components are only `layout.tsx`, `objects/[id]/page.tsx`, and the static shell of `/sky/3d`.

---

## 13. 3D sky (Phase 1–17 and A–C — `/sky`, `components/sky/*`, `lib/skyScene.ts`, `lib/skyCatalogTargets.ts`, `lib/skyCoordinates.ts`, `lib/skyHorizonSilhouette.ts`, `lib/skyTime.ts`, `lib/skyGrid.ts`, `lib/starLabels.ts`, `lib/constellationLabels.ts`, `lib/skyObjectSearch.ts`, `lib/targetMarkerAtlas.ts`, `lib/targetLabelAtlas.ts`)

A hybrid 3D planetarium is planned. Phase 1 established the renderer and coordinate contract; Phase 2 added a shared star/catalog scene model; Phase 3 added the catalog-object layer with blocked-horizon styling; Phase 4 draws the measured horizon as a continuous, provenance-styled silhouette; Phase 5 adds a relative time preview; Phase 6 adds an optional 30° altitude/azimuth grid; Phase 7 makes catalog markers tappable; Phase 8 adds optional names for the brightest catalog stars; Phase 9 adds optional constellation names positioned from the visible stars. Phase 10 is the visual foundation: design tokens, one-call point-shader stars, category-specific target symbols, quieter grid/horizon styling, and a compact readout with all controls below the dome. Phase 11 expands the shared catalog from 24 to 143 stars using J2000 positions and V magnitudes from the IAU Catalog of Star Names, so the dome shows real naked-eye patterns without simulated stars. Phase 12 adds an in-dome object details card: a target tap selects the object, shows its altitude, azimuth, clear/blocked status and catalog description, and offers a link to its full page instead of navigating immediately. Phase 13 adds a keyboard-reachable object finder below the dome (`lib/skyObjectSearch.ts`): it filters the targets in the shared scene by name, centres the view on the chosen object with the same ±90° pitch clamp as dragging, and opens its details card. The card gains a **Center** action that returns to the selected object after looking away. Phase 14 extends the finder and details card to named catalog stars: `buildStarTargets` derives selectable star entries from the visible shared scene and measured horizon, so searching "Vega" centres the star and opens the same card with its V magnitude and no object-page link; star entries stay out of the marker layer. Phase 15 makes those named stars directly selectable in the dome: a tap near a star point uses a screen-sized picking radius, and a visible star name is also tappable. Both paths resolve the star to the same target card; drags and stars hidden behind the measured silhouette do not select. A recommendation card links to `/sky?target=<id>`: the initial camera is aimed with `focusViewOnTarget`, the target is selected so its details card opens, and a gold ring marks it. This reuses the existing target layer and adds no second renderer. Phase 16 completed the sphere geometry and added motion navigation: the camera quaternion is built from yaw and pitch directly (`lib/skyOrientation.ts`) so the zenith is reachable, and `lib/deviceOrientation.ts` plus `hooks/useSkyMotion.ts` map the W3C device orientation, screen rotation and optional compass reference onto that same camera. The sensor moves only the camera; stars, constellation segments, catalog targets and the measured silhouette keep the time-and-place positions the scene builders gave them, and manual drag/pinch remain available whenever motion is off or unavailable. Phase 17 removes the 2D chart: `/sky` is the only sky map, old `?view=2d` and `/sky/3d` links resolve to the planetarium, and a WebGL-less browser gets an explanatory panel instead of a chart. It also extends the shared scene and catalog targets to both hemispheres, adds a translucent ground veil and sub-horizon dimming, a zenith reference, a collapsible layer panel, and a complete-sphere onboarding step. Phase B draws every catalog marker from one atlas texture in one `points` draw call. Phase C does the same for the target names: `lib/targetLabelAtlas.ts` shelf-packs the measured labels into one text atlas, one instanced quad field billboards them in view space, and picking tests a per-label screen rectangle instead of a sprite. Both atlases are cached by signature, so the once-a-minute scene refresh reuses the texture instead of redrawing and re-uploading it. Phase 18 expands the star field to 8,863 HYG stars with a render-only limiting-magnitude slider, B−V colours, proper motion, and designation/alias search; Phase 19 imports 96 Messier objects from OpenNGC and replaces the four hand-drawn chains with all 88 IAU constellation line patterns. Phase 20 centralizes settings in a versioned `astrolens-settings-v2` record, turns observing sites into profiles with isolated horizons, and wires appearance, navigation, units, object visibility, equatorial-grid, and accessibility preferences through the dome, object pages, weather, and equipment views.

- **Route and loading:** `/sky` is the planetarium, not a mode of a chart; `/sky/3d` only forwards old deep links. `Sky3DLoader` (`"use client"`) reads WebGL support from a `useSyncExternalStore` capability store (`lib/webgl.ts`; server snapshot `"unknown"` → preparing state) and only then dynamically imports `SkyView3D` with `ssr: false`. Three and React Three Fiber are therefore absent from the initial `/sky` bundle and from every other route. Without WebGL the loader shows an explanatory panel and no chart, because the 2D chart was removed in Phase A. `?target=` and `?planet=` are read from `lib/urlState.ts` (an external store over `window.location.search`), so the server and first client render both produce the loading state and hydration never disagrees with the URL.
- **Touch and keyboard:** the dome surface sets `touch-action: none`, tracks pointers in a map, and only calls `setPointerCapture` after 6 px of travel so taps still reach markers. There is deliberately **no `onLostPointerCapture` handler**: a touch pointer begins with implicit capture on the canvas, and moving capture to the wrapper fires `lostpointercapture`, which previously ended every finger drag after its first move. Drags end on `pointerup`/`pointercancel`. Arrow keys look around (3° per press, 10° with Shift), `+`/`−` zoom, and `Escape` closes the planet sheet. This was verified with real CDP touch events on an emulated 390 px phone, not with mouse simulation.
- **Frame:** the scene uses a right-handed East–Up–South frame (`+X` east, `+Y` zenith, `−Z` north, `+Z` south). A Y-up frame with north as `+Z` is left-handed and mirrors the sky east–west; do not switch it back. `lib/skyCoordinates.ts` converts `(altitude, azimuth)` to `r·(cos alt·sin az, sin alt, −cos alt·cos az)` and back, plus `clampViewPitch` (±90°) and the 16-wind `compassLabel`. The camera quaternion (`lib/skyOrientation.ts`) is `Ry(−yaw)·Rx(pitch)`, which keeps the horizon level and stays defined at the poles. Altitude/azimuth never get computed in the renderer.
- **Shared scene:** `lib/starCatalog.ts` merges the curated IAU-CSN overlay (`data/stars.ts`, 143 named stars) with HYG v3.8 rows to V ≤ 6.5 (`data/star-catalog.v1.json`), matching by position so a designation never creates a second star. `lib/starField.ts#getStarFieldPositions` applies catalog proper motion and one precession rotation for the whole field, then the same `"normal"` refraction as the rest of the app; `getDeepSkyPosition` delegates to the same path. `lib/skyScene.ts#buildSkyScene` keeps stars on both hemispheres, emits constellation segments from the 88 IAU line patterns (`lib/constellationLines.ts`), and keeps finite positioned targets. `SkyView3D` is the only consumer; the shared scene refreshes once a minute on `/sky`, and the renderer filters by limiting magnitude without touching the catalog or search.
- **Target layer:** `lib/skyCatalogTargets.ts#buildCatalogTargets` positions every catalog object with `getCatalogPositions`, keeps objects on both hemispheres, and sets `blocked` when the measured horizon reaches the object's altitude (which is always true below 0°). The 3D dome uses a category symbol (planet ring, moon crescent, galaxy ellipse, nebula cloud, cluster dots, or generic star cross) with a billboarded name; clear objects are muted green, blocked objects muted red and still visible. Since Phase B (`lib/targetMarkerAtlas.ts`) every marker shares one atlas texture and one `points` shader draw call: the plan assigns a symbol cell or a deduplicated 24-step phase-disc cell per target, and the field carries per-point cell, color, opacity, and relative disc size. Picking reuses that same field with a point threshold derived from the current FOV and viewport height, so the hit target stays 44 px-equivalent. Since Phase C the names are not sprites either: `lib/targetLabelAtlas.ts` packs the measured text into one atlas, one instanced quad field draws every label (billboarded in view space so it keeps a constant screen size), and its picking tests a per-label screen rectangle with a 44 px floor. Only the selected target's gold ring is still a sprite. Both atlas textures are cached by signature, so a scene refresh that keeps the same cells reuses the uploaded texture. Tapping a marker or its label selects it and opens a dismissible in-dome details card, and the card's **Full details** link goes to `/objects/[id]`. A gold ring around the selected marker survives camera movement and makes a recommendation handoff visible. Pointer capture is deferred until a gesture travels more than 6 px, so a drag starting on a target looks around and never selects it. Objects below the mathematical horizon are dimmed and remain selectable. `buildStarTargets` reuses the same positions and block rule for named stars and feeds the finder, dome picking, and details card, but never the marker layer.
- **Measured silhouette:** `lib/skyHorizonSilhouette.ts#buildHorizonSilhouette` samples `estimateHorizonAltitude` every 1° plus every exact profile azimuth, including the 360° wrap vertex. It returns altitude, provenance (`measured`/`interpolated`/`bounded`/`constant`), and uncertainty only for exact measured directions. The renderer builds an opaque dark filled surface from altitude 0 to each sample and a muted provenance-colored top edge: measured blue, interpolated slate blue, wide-gap bound lavender. Faint caps mark recorded uncertainty at measured directions only; interpolated spans are not given an invented interval. No tree or building geometry is generated.
- **Time preview:** `lib/skyTime.ts` clamps a relative offset to ±12 hours and formats it for the control. The slider steps every 15 minutes and feeds the preview `Date` into `buildCatalogTargets` and `buildSkyScene`; the scene refreshes once a minute around that instant. **Now** resets the offset. This is a what-if preview: it never writes the offset to storage, changes the observer's saved profile, or advances on its own.
- **Grid:** `lib/skyGrid.ts` returns short segments for altitude circles at 30° and 60° and azimuth meridians every 30°, sampled every 2° and converted by the same `horizonToVector` as every other scene object. The renderer draws it at low opacity and labels the 30° and 60° circles at north and south. The **Grid** layer toggle is off by default and has a 44 px target; it is a navigation aid, not an obstruction measurement.
- **Star names:** `lib/starLabels.ts#selectLabeledStars` gates labels by magnitude and field of view: ≤1.5 at 75° and wider, ≤2.0 at mid zoom, ≤2.5 at 45° and narrower, so zooming in reveals fainter names without crowding the wide view. The **Names** toggle is off by default; when enabled it adds billboarded names only for stars already above the mathematical horizon. Labels sit slightly above each star and render at the same order as the star field, beneath the silhouette fill, matching the star layer's occlusion. No name is fabricated for an uncatalogued star.
- **Constellation names:** `lib/constellationLabels.ts#buildConstellationLabels` deduplicates each chain, keeps constellations with at least two visible stars, and averages those stars in the EUS frame. The **Const.** toggle is off by default. Its label is tied to the visible portion of the pattern, not a fixed catalog coordinate, so it moves and disappears with the time preview and the shared scene.
- **Scene contents:** a canvas-textured gradient dome (BackSide sphere, radius 100), a horizon `lineLoop` at radius 0.995R, tick marks every 15° (longer at cardinals), and billboarded N/E/S/W labels at 5° altitude. Stars are one `THREE.Points` object at 0.96R with per-star size, brightness, and color attributes in a shader; the same object is the sole star-picking target, with a Three point threshold derived from the current FOV and viewport height so the hit radius stays 44 px-equivalent without another draw call; visible star-name sprites are tappable too; constellation `lineSegments` sit at 0.955R. Catalog markers sit at 0.965R with labels at 0.94R; the labels are one instanced quad field, not one sprite per name. A camera sits at the origin, and its orientation is derived from yaw/pitch into a quaternion handed to a declarative `<perspectiveCamera>`; no Three object is mutated from React render code.
- **Controls:** one-finger or mouse drag looks around (yaw clockwise from north, pitch above the horizon), with sensitivity scaled by FOV; two-pointer pinch and wheel change FOV (35–95°); **Face north** resets yaw/pitch to 0; **Zenith** pans pitch to 90°, and target selection, **Face north**, and **Zenith** share the shortest-arc pan; **C** recentres the selection. The **Grid**, **Horizon**, **Ground**, **Names**, and **Const.** layer buttons live in a collapsed **Layers & labels** disclosure; **Ground** hides the lower-hemisphere veil (and stops dimming sub-horizon stars) so the complete sphere can be inspected below the dome, and the camera buttons sit beside it; all expose `aria-pressed` where applicable. There is deliberately **no automatic rotation**, and the scene uses `frameloop="demand"` so it renders only when the view or scene content changes.
- **Object finder:** `lib/skyObjectSearch.ts#searchSkyTargets` normalizes case, accents, and spacing, then ranks exact names before whole-name prefixes, word starts, and substrings. It receives `scene.targets` plus `buildStarTargets` entries for the visible named stars, so an object below the horizon still cannot be found while any catalog star above it can. `focusViewOnTarget` sets yaw to the target azimuth and pitch to its altitude through `clampViewPitch`, so a zenith object is centred at 90°. Selecting a result opens the same details card as a dome tap and pans the camera to it along the shortest arc (280–700 ms, reduced-motion aware, cancelled by a drag), giving the WebGL markers and star field a keyboard path; a star card shows its V magnitude and omits the object-page link. The finder sits below the dome with a 44 px input and result rows.
- **HUD and layout:** the overlaid HUD is only a compact heading/compass/pitch/FOV readout. The layer and camera toolbar, drag hint, and time preview are in normal flow below the dome, so they cannot cover the sky or sit under the mobile navigation; the Sky page header no longer has a view switch. Below the controls are observer coordinates, counts, the clear/blocked object legend, and the measured/interpolated/wide-gap silhouette legend. With no saved horizon, the page links to the horizon workflow.
- **Testing:** `lib/skyCoordinates.test.ts` covers cardinal unit vectors, zenith, radius scaling, alt/az round trips, pitch clamping, compass labels, and camera screen handedness (east appears right of north; higher azimuth appears right of east). `lib/skyScene.test.ts` covers catalog validity, refracted positions, horizon filtering, constellation segments, target filtering, and invalid input. `lib/skyCatalogTargets.test.ts` covers math-horizon filtering, blocked-horizon marking, empty horizons, position parity, star-target ids/mapping, and star blocked state. `lib/skyHorizonSilhouette.test.ts` covers continuity, interpolation, wide-gap bounding, exact measured uncertainty, constant and empty profiles. `lib/skyTime.test.ts` covers offset clamping, date shifting without mutation, and relative labels. `lib/targetMarkerAtlas.test.ts` covers symbol selection, phase-disc deduplication, lit-side and Moon-fill cells, bucket clamping, target-to-cell mapping, and the atlas cache signature. `lib/targetLabelAtlas.test.ts` covers shelf packing, row wrapping, oversized names, normalized cell rectangles, duplicate keys, unusable measurements, and the label cache signature. `lib/labelCollision.test.ts` covers priority order, pinned selections, padding, ineligible and off-screen labels, dropped labels not blocking others, and deterministic ties. `lib/observatorySettings.test.ts` and `lib/savedLocations.test.ts` cover per-field storage validation, defaults, duplicate ids, and the stored limits. `lib/appSettings.test.ts` covers v2 defaults, per-field validation, profile deduplication and limits, legacy migration with per-site horizon isolation, active-profile authority, presets, profile activation/editing/deletion, and preference reset. `lib/units.test.ts` covers distance, aperture, elevation, temperature, wind, and angular-size conversions, including unavailable values. `lib/equatorialGrid.test.ts` checks the grid size, coordinate bounds, parity with the star-field precession/refraction path, and invalid locations. `lib/onboardingState.test.ts` covers skip and replay state. `lib/skyGrid.test.ts` covers grid counts, hemisphere bounds, altitude-circle placement, alternate steps, and invalid steps. `lib/starLabels.test.ts` covers the magnitude threshold, catalog order, and empty input. `lib/starCatalog.test.ts` checks the expanded set against IAU anchor positions/magnitudes, covers the non-IAU Navi entry, bounds brightness, and rejects coincident points. `lib/constellationLabels.test.ts` covers visible-star centroids, repeated-name deduplication, visibility minimums, and invalid settings. Browser checks cover WebGL context creation, the shader star field, star/segment/object counts, category symbols, green/red clear/blocked styling, silhouette rendering with a saved profile, time-preview updates and reset, layer toggling in the below-dome toolbar by mouse and touch, star-name and constellation-name toggling, target taps by mouse and touch, target-name taps (a label opens the same details card as its marker), named-star finder results and star cards (V magnitude, no object-page link) at desktop and 320/390 px, named-star dome selection by mouse and touch, drag suppression from a star, blocked-star non-selection, the in-dome details card (opens without changing route, 44 px close target, correct full-details link, closes cleanly), drag-start-on-target suppression, drag heading changes, pitch, resets, control/nav collision at 390×844 and 320×568, mobile overflow, the no-WebGL fallback, and confirming the Three chunks are loaded only for the 3D view. Emulated-iPhone runs at 390×844 and 320×568 with 4×/6× CPU throttling exercised touch drag, two-finger pinch, reset taps, and scroll containment: targets are 44 px, no horizontal overflow, and no long tasks occurred during interaction after settling. Initial renderer load remains the dominant cost (roughly 4–8 s under 4–6× CPU throttling with SwiftShader). A physical iOS/Android GPU run is still outstanding.
- Mobile-first sizing (`min-h-11`/`min-h-12` touch targets, `sm:`/`md:` breakpoints, safe-area insets) is a deliberate requirement, as the scanner only makes sense on a phone.

---

## 14. Release surfaces (Phase 7 — public beta)

### 14.1 First run

- `hooks/useOnboarding.ts` stores completion in `localStorage["astrolens-onboarding-v1"]` and exposes it through `useSyncExternalStore` with a `"done"` server snapshot, so no overlay renders during prerendering and hydration never disagrees. Skipping writes the same key as finishing, so the intro cannot nag.
- `components/Onboarding.tsx` is a seven-step modal: what the app does, location, navigation mode, Bortle class plus visual preset, optional equipment, horizon setup, and opening the planetarium. Every step is optional, Skip and Escape close it, and it uses `aria-modal`/`aria-labelledby`. The location step calls geolocation directly so a new observer never has to find Settings first. Settings → Preferences can replay it with `reopenOnboarding()`.
- The app still ships with New York as the default observatory. Because presenting that as "your sky" is the most misleading thing a first run can do, `components/SetupPrompt.tsx` renders on `/` until `locationConfirmed` is true, and both the prompt and the intro set the flag through `confirmLocation()`.
- Manual coordinate entry uses text inputs (`inputMode="decimal"`) with a local draft committed on blur or Enter. A controlled `type="number"` field silently rejected the intermediate `-`, so west longitudes could not be typed; that regression is covered by the pattern in `LocationSelector`.

### 14.2 Failure surfaces

- `app/error.tsx` catches route render failures and keeps the root layout (navigation and observatory state) mounted. It offers `retry()` plus links to `/sky` and `/settings#data`, and records the failure.
- `app/global-error.tsx` replaces the root layout with its own document and inline styles, because the failure may be in the font, provider, or navigation code above it.
- `app/not-found.tsx` replaces the default 404 with routes back into the app. Next still returns a real 404 status.
- `components/OfflineNotice.tsx` renders a one-line banner from `navigator.onLine` (server snapshot `true`, so nothing flashes). Local computation keeps working; weather and satellite passes wait for a connection.
- Weather failure, TLE failure, denied geolocation, and an unavailable camera all keep their existing local fallbacks (see sections 6.7 and 7), verified by blocking the Open-Meteo and TLE hosts and by denying the geolocation permission.

### 14.3 Local diagnostics and privacy

- `lib/diagnostics.ts` keeps the last 20 uncaught errors in `localStorage["astrolens-diagnostics-v1"]`: timestamp, kind, message, a trimmed stack, the route path (query strings stripped), online state, user agent, and viewport. It records no coordinates, horizon data, journal text, or saved objects, and it never uploads anything.
- `components/DiagnosticsReporter.tsx` captures `error` and `unhandledrejection`; route and global boundaries record their own failures. Settings → Data & privacy can count, export, and clear the log, and export every other `astrolens-*` key as one JSON file.
- Deleting all data clears every key and reloads, because the observatory provider would otherwise re-persist its in-memory state.
- `/privacy` is the user-facing statement of what stays on the device, what is sent (rounded coordinates to Open-Meteo, satellite ids to the TLE mirror, model files from the Hugging Face CDN), and what the app cannot promise (comparative scores, forecast weather, unvalidated scanner accuracy, device-local clock).
- The observation journal keeps its own JSON export; there is no import.

### 14.4 Deployment and discoverability

- `app/manifest.ts` and `public/icon.svg` provide install metadata; the root layout sets `applicationName`, `formatDetection`, Open Graph basics, an icon, and `themeColor` `#080d19`.
- Client pages cannot export `metadata`, so `/sky`, `/plan`, `/journal`, `/settings`, and the diagnostics group each have a small server `layout.tsx` carrying page titles. Diagnostics and Settings are `noindex`, and `app/robots.ts` disallows the three validation routes.
- `.github/workflows/ci.yml` blocks on `npm run typecheck` (`next typegen && tsc --noEmit`), `npm run test:run`, `npm run build` (the build also prerenders every route, which catches client-only values), and `npm run lint`. Type generation must run first: a fresh checkout has no `.next/types`, and Next 16's global `LayoutProps`/`PageProps` helpers live there.
- Next is pinned to **16.5.1**: 16.4.0 was flagged by `npm audit` for a critical advisory that included a Cache Components cache-poisoning issue, and this app enables `cacheComponents`.
- `new Date()` read during a client render breaks prerendering under `cacheComponents` ("unstable value"); device-dependent values are read at module scope and exposed via `useSyncExternalStore` with a server snapshot.

### 14.5 Measured state at the end of Phase 7

- First-load JavaScript is **883 KB** across 18 scripts for `/`, `/sky`, and `/settings` (down from 1,413 KB); the 530 KB segmentation runtime is fetched only when the scanner scrolls into view.
- At 390 px: `/` 148 words / 1.1 screens, `/sky` 362 / 3.4, `/plan` 679 / 4.0, `/journal` 181 / 1.7, `/settings` 942 / 6.6. At 320 px every route reports **0 px** horizontal overflow.
- `tsc` is clean, 56 test files / 590 tests pass, `next build` prerenders every route (118 object pages), and `npm audit --omit=dev` reports 0 vulnerabilities.
- Browser checks in this phase covered: onboarding once and skip persistence, setup prompt clearing on manual entry, negative latitude/longitude entry, error boundary and diagnostics capture, data export/delete, offline banner, scanner Beta label, per-route titles and robots, the planet sheet and object page agreeing on altitude/azimuth, a 60° obstruction taking "well placed" from 4 to 0, journal save + reload, and a real CDP touch drag on the dome (0° → 19°).
- Still unverified: physical iOS/Android hardware, Safari/Firefox engines, and the deployed production URL (no deployment is configured in this repository).

---

## 15. Equipment catalog and personal equipment (Phase D — `/equipment`, `lib/equipmentCatalog.ts`, `data/equipmentCatalog.ts`, `lib/equipmentCollection.ts`, `lib/equipmentFormat.ts`, `hooks/useEquipmentCollection.ts`, `components/equipment/*`)

Phase D adds a curated equipment catalog and a personal equipment store. It does **not** change the suitability model: `lib/equipment.ts` still consumes the representative `TELESCOPES`/`EYEPIECES` profiles through `settings.telescopeId`/`eyepieceId`.

- **One record type, nine categories.** `CatalogRecord` carries id, category, product type, manufacturer, name, optional model, an original description, `specs`, `source`, `verification`, and an optional image URL. `EquipmentSpecs` is a flat optional-field interface in canonical units (mm, degrees, kg, g, µm); a missing value stays absent. `validateSpecs(category, specs)` returns human-readable problems per category: plausible ranges, barrel sizes in {0.965, 1.25, 2}, positive factors, and a sensor-consistency rule that rejects a sensor whose width or height disagrees with `resolution × pixel size` by more than 5%.
- **Catalog content.** 45 records: 10 telescopes, 8 eyepieces, 3 Barlows, 2 reducers, 7 filters, 5 cameras, 5 mounts, 3 binoculars, 2 accessories. Every record is `verification: "manufacturer-listed"` — transcribed manufacturer figures, **not re-fetched** in this build; none is marked independently verified. No prices are stored. `data/EQUIPMENT_SOURCES.md` records the method and the fields a person should check first.
- **Derived values, never stored.** `getFocalRatio`, `getMagnification` (with optional Barlow), `getTrueFieldOfViewDegrees` (apparent-field approximation), `getExitPupilMm`, `getImagingFieldOfViewDegrees`, and `getImageScaleArcsecPerPixel` (206.265 × pixel size ÷ effective focal length). Each returns null when an input is missing, so an incomplete setup cannot produce a number that looks measured.
- **Compatibility.** `assessCompatibility` checks eyepiece, Barlow, and filter barrel fit, reducer design lists, and mount payload against the carried weight. Status is `incompatible` if any check fails, `unknown` if nothing can be checked, `confirmed` only when every check ran and passed, and `potential` otherwise. Payload within capacity yields `potential` with an explicit note that capacity is not an imaging guarantee. These values are ready for Phase E.
- **Personal equipment.** A personal item copies the catalog specs when added (so later catalog edits do not rewrite history), carries ownership (`owned`/`wanted`/`sold`/`loaned`), optional purchase date, condition, notes, a small downscaled image, an `active` flag, and `specsAreCustom`. Adding the same catalog record twice returns the existing item. Custom entries are validated with the same `validateSpecs`, require only a name and the category's essential values, and are marked as the user's own entry.
- **Setups.** `EquipmentConfiguration` references personal item ids only: telescope or binoculars, eyepiece, optional Barlow, reducer, mount, filters, cameras, accessories, notes, and a single default. Deleting an item clears every slot that referenced it; deleting the active setup clears `activeConfigurationId`.
- **Persistence.** `localStorage["astrolens-equipment-v1"]`, version 1, validated per field by `parseEquipmentCollection`: bad items are dropped, duplicate ids collapse, dangling references are cleared, one default is enforced, and an active id that does not exist becomes null. It is read through `useSyncExternalStore`, so hydration matches the server. The previous settings selection is preserved and is **not** converted into a personal item, because selecting a product is not ownership.
- **Scoring bridge.** Activating a setup calls `representativeSelection`: only a personal item whose `catalogId` is one of the shipped representative profile ids (`starter-refractor`, `classic-reflector`, `dobsonian-8`, `compact-catadioptric`, `eyepiece-32`, `eyepiece-25`, `eyepiece-10`) moves `telescopeId`/`eyepieceId`. Otherwise the ranking keeps its selection and the interface says so. Full specification-driven scoring is Phase E work and is not implemented here.
- **Interface.** `/equipment` has three tabs: **Browse catalog** (search, category chips, design filter, aperture and focal-length range, sort, expandable specification rows, provenance block, add to my equipment), **My equipment** (grouped list, active toggle, edit, remove, custom-entry form with category-specific fields), and **Setups** (create, edit, activate, remove; compatibility badge with per-check lines; derived magnification, true field, and exit pupil). Settings → Equipment links to it and keeps the representative selector and comparison. The page is not in the main navigation.
- **Tests.** `lib/equipmentCatalog.test.ts` and `lib/equipmentCollection.test.ts` cover catalog integrity, validation, derived values, compatibility, search/filter/sort, parsing, deduplication, limits, custom entries, setups, and the representative bridge. Browser check `scripts/browser-check.mjs equipment` verified search, add, list, setup creation and activation, and persistence after reload.
- **Known limits.** The catalog is curated and small; none of the 45 records has been re-verified against its source page; images are absent from catalog records (no licence-cleared set exists); user images are limited to a 320 px JPEG data URL in local storage; and compatibility can only check fields that both records carry.

## 16. Equipment-aware calculations (Phase E)

**One engine.** `lib/optics.ts` owns every optical number in the app. The Phase D primitives (`getFocalRatio`, `getMagnification`, `getTrueFieldOfViewDegrees`, `getExitPupilMm`, `getImagingFieldOfViewDegrees`, `getImageScaleArcsecPerPixel`) moved there unchanged and are re-exported from `lib/equipmentCatalog.ts`, so there is still one implementation. New calculations: effective focal length with accessory factors, field-stop true field, Dawes and Rayleigh limits, collecting area and ratios, a limiting-magnitude estimate, and the `buildVisualPerformance` / `buildImagingPerformance` bundles. `OPTICAL_FORMULAS` records each formula, its method (`approximate` or `theoretical`), and its assumptions, which the dashboard renders.

Formulas: `M = F_eff ÷ F_eyepiece`; `F_eff = F × Π factors`; `TFOV ≈ AFOV ÷ M`; `TFOV ≈ 57.3° × field stop ÷ F_eff` (preferred when a field stop exists); `EP = D ÷ M`; `f/# = F_eff ÷ D`; `θ_Dawes ≈ 116″ ÷ D(mm)`; `θ_Rayleigh ≈ 138″ ÷ D(mm)`; `A ∝ D²`; `m ≈ NELM + 5·log10(D ÷ d_pupil)`; imaging `FOV = 2·atan(sensor ÷ 2F_eff)` and `scale = 206.265 × pixel(µm) ÷ F_eff(mm)`.

**Gear resolution.** `lib/equipmentGear.ts` turns the active saved configuration into validated specifications plus the two performance bundles, filter list, factors, and compatibility result. `selectObservingGear` reads the collection the caller already subscribes to (no storage access). A telescope with no eyepiece keeps an aperture assessment and reports that magnification is unknown; nothing is invented.

**Assessment.** `assessEquipment` accepts an optional `gear`. With gear it uses the real aperture, the field-stop-or-AFOV true field, the practical magnification ceiling (2× aperture, labelled illustrative), exit pupil (very small pupils, and larger-than-pupil only when the observer configured their pupil), object class, and owned-filter matches from `lib/filterGuidance.ts`. Sky brightness, weather, and the Moon stay in `assessTarget`, so they are applied once. Without gear the previous representative-profile path runs unchanged. `RecommendationOptions.gear` carries the gear through `evaluateObservingReport`, `buildObservingWindows`, and `buildSessionPlan`.

**Filters.** `suggestFilters` is object-class based: UHC and H-beta for emission nebulae, OIII additionally for planetary nebulae, lunar for the Moon, colour `possible` for planets, and nothing for galaxies, clusters, and stars. Advice states that a filter changes contrast, not brightness, and cannot remove broadband light pollution.

**Interface.** `/equipment` shows an *Active setup performance* card from the same gear (visual and imaging values, compatibility, pupil input, formula disclosure). The sky object card shows `With <setup>` plus magnification, field, exit pupil, and a fits/does-not-fit line. The dome's **Field** layer draws a ring whose angular radius is the equipment field, oriented with the camera in `SkyScene3D`; it is separate from the camera FOV and the HUD says when the field is wider than the view. It is component state, not a saved preference.

**Observer pupil.** `EquipmentCollection.eyePupilMm` (2–8 mm, optional, validated on load) feeds the exit-pupil comparison. With no value the check is `unknown`, never assumed.

**Verification.** `lib/optics.test.ts` pins hand-computed references (200 mm f/5 train, field stop, reducer f/6.3, 600 mm sensor field, image scale, Dawes/Rayleigh, area, limiting magnitude); `lib/equipmentGear.test.ts`, `lib/filterGuidance.test.ts`, and `lib/gearAssessment.test.ts` cover gear resolution, compatibility, filter matching, object-class assessment, and report integration. Browser check: the performance card showed f/5.0, 26×, 1.92°, 5.0 mm, and limiting magnitude 11.6; the Field layer produced `Eyepiece field 1.92° · 26×`; the Orion Nebula card showed `With Visual deep-sky` and `The object fits in this field`. The ring itself is drawn geometry and was not visually inspected.

**Limits.** Calculations are nominal, not measured: Barlow and reducer factors vary with spacing, apparent-field fields overstate wide eyepieces, and the limiting-magnitude estimate ignores transmission, magnification, and observer experience. There is no double-star separation in the catalog, so no resolution-versus-separation claim is made. Atmospheric seeing is not measured, so no "maximum useful magnification from seeing" figure exists. Back-focus and image-circle compatibility are not modelled because the catalog does not carry those values.

## 17. Scan-integrated recommendations (Phase F)

**Data flow.** The scanner and its review UI are unchanged. Accepted values reach the active profile only through `mergeReviewedHorizonMeasurements` (reviewed scan points with provenance) or the manual editor, and the profile is stored in `astrolens-settings-v2`. `evaluateObservingReport` reads that profile and calls `assessLocalHorizon(azimuth, altitude, horizon)` once per object. The same helper is used by `buildObservingWindows`, `buildSessionPlan`, the `/sky` route's selected-target card, and (through `estimateHorizonAltitude`) the dome silhouette. No component recomputes obstruction geometry.

**States and margin.** `classifyLocalVisibility` returns `below-mathematical-horizon` (altitude ≤ 0), `blocked` (altitude ≤ obstruction), `marginal` (clearance under 5°, or under 10° where the direction is only a wide-gap bound), or `clear`. `marginal` is a safety margin, not a hard gate: the object stays observable but the copy says it is too close to the obstruction edge. `visibilityStatus` keeps its previous meaning and additionally folds in the object type's preferred minimum altitude, so a target can be `clear` locally and still `low` for its type.

**Coverage and confidence.** `summarizeHorizonCoverage` samples the compass every 2° with the same estimator and reports the share of directions that are interpolated, bounded across a gap wider than 45°, or absent. A profile is `surveyed` only with at least 8 stored directions and no wide-gap bound; otherwise it is `partial`, and an empty profile is `none` with 100% unknown. Per-direction confidence is heuristic: measured = high (medium if the recorded uncertainty exceeds 5°), interpolated or constant = medium, wide-gap bound = low, no data = unknown. It is a data-quality label, never a probability.

**Explanations.** The geometric copy now uses the actual values and direction, e.g. `Visible: 24.0° above your local horizon (12.0° in the ENE direction)`, `Blocked by your local horizon in the ESE (30.0°)`, or `Too close to the local obstruction boundary: only 2.1° clear`. A wide-gap bound is named as such. With no scan the copy says a clear horizon is assumed instead of claiming a measurement.

**Time awareness.** `buildObstructionCrossings` sweeps a target forward (default 6 h at 10 min) with the same obstruction lookup and reports the first sampled time it clears the local obstruction, the first time the obstruction reaches it again, the set time, and the peak altitude. The `/sky` route computes this only for targets that are not observable now (at most 24), so the page cost stays small. Times are sample-accurate and labelled "around"; they are planning geometry, not a forecast and not a second score.

**Interface.** `/sky` has four filters over the single report: Best now, Visible now, Soon, and Blocked, with counts. `filterRecommendations` only filters and sorts; it never re-scores. Cards show name, type, status, score, one explanation, the local-horizon line, the best window, and links; altitude/azimuth, motion, transit, equipment, factor shares, and horizon confidence are behind "Why this target?". Rows show the same essentials in one line. The dome card shows the route's `assessLocalHorizon` summary and, for a blocked target, the sampled clearing time. The dome legend counts only above-horizon objects hidden by the profile, so it matches the Blocked filter.

**Verification.** `lib/horizonVisibility.test.ts` covers coverage levels, wide gaps, the 0°/360° boundary, measured/interpolated/bounded confidence, the marginal margin, crossing times, and parity between the silhouette and the engine. `lib/scanRecommendations.test.ts` covers reviewed-scan blocking, immediate updates when the profile changes, no-scan behaviour, partial coverage, location-specific profiles, a later window for a blocked target, and the filters. The suite is 731 tests. Browser check at 390×844 with a four-direction profile: the page showed `4 measured directions; 98% of directions span gaps wider than 45%…`, filters `Best now (19) / Visible now (23) / Soon (18) / Blocked (24)`, M77 blocked at 29.3° with `Clears your local horizon (ESE) around 5:54 PM`, and the dome card showed the same obstruction and clearing time. No physical phone was used.

**Limits.** The profile is an angular measurement, so the app cannot say whether an obstruction is a tree, a building, or a hill. A missing scan is still treated as a clear horizon, but now says so. Confidence is heuristic and uncalibrated. Crossing times are sampled at ten-minute steps and ignore weather, twilight, and equipment. The accuracy dataset remains unlabeled, so no field accuracy figure is claimed.

## 18. Observing sessions, live tracking, and history (Phase G)

**Reuse, not a second planner.** A session does not add astronomy. `lib/sessionPlanner.ts` still samples every object with `assessTarget` and `assessLocalHorizon`; `lib/observingSession.ts` only turns a plan into a saved record, filters the catalog by the selected objectives before scheduling, and preserves what the observer recorded. Equipment comes from the same active gear (`lib/equipmentGear.ts`); weather comes from the same hourly Open-Meteo provider with current-condition fallback; the horizon is the active profile's approved measurements. The schedule order is the existing transparent heuristic: targets whose usable window closes soon outrank slightly better targets that stay up longer, and each block states its reason.

**Session record.** A session stores the date, start and end, location, Bortle class, equipment snapshot (label and whether general assumptions apply), objectives, minimum altitude, horizon point count and coverage level, conditions snapshot, overall notes, and one record per target (`objectId`, copied name and type, planned block, score, rating, reason, status, manual flag, notes). Target statuses are `planned`, `observed`, `skipped`, `unsuccessful`, and `saved`. A session without registered equipment records `generalAssumptions: true`, and the interface says general observing assumptions apply.

**Merging and change notice.** When the plan is rebuilt (time, location, Bortle, equipment, horizon, minimum altitude, objectives, or forecast cloud cover changes), `mergeSessionTargets` keeps the observer's status, notes, and manual flag for every object still in the plan, keeps manual targets and any target with a result even if the generated schedule dropped it, and updates only the planned times, score, and reason. `describePlanChanges` compares the saved `planInputs` with the current inputs and the panel lists the reasons above the schedule until dismissed or saved. Nothing resets a completed observation.

**Persistence.** `localStorage["astrolens-observing-sessions-v1"]` holds `{ version: 1, sessions }`. `parseSessionStore` accepts a bare array as a legacy store, rejects unknown versions, validates every field independently, drops unknown object ids and duplicate session ids, rejects sessions with invalid or reversed times, and caps history at 50. A failed write keeps the previous sessions and surfaces an error. The hook reads through `useSyncExternalStore`, so hydration is safe.

**Timeline and interface.** `/plan?tab=session` has three modes: Plan, Observe, and History. Plan contains the date, start, length, minimum altitude, objectives, equipment line, save/start buttons, the session timeline, the ordered schedule with status buttons and per-target reasons, session notes, and a manual target picker. The timeline draws one row per target with the usable window, the scheduled block, red spans where the target is above 0° but behind the horizon, twilight bands, a cloud-cover strip, and selectable rows whose details show window, peak, blocked periods, and reason. Observe shows the current target's live altitude and azimuth from `getPositionedCatalogObject`, its local horizon assessment from `assessLocalHorizon`, the remaining planned window, the next target, equipment, a 3D link, status buttons, per-target notes, and a target list. It needs no GPS, camera, or orientation permission. History lists saved sessions with results, notes, open, complete, and delete actions. The existing Tonight, Events, and Passes tabs are unchanged. A reload restores the session whose start equals the planned start time, so the Plan panel says "Update saved plan" instead of adding a second copy of the same night; the Sun is not offered as a manual target.

**Verification.** `lib/observingSession.test.ts` covers form parsing, defaults, objective matching, counts, status and note updates, manual targets, merge preservation, change explanations, versioned storage and migrations, horizon-blocked scheduling, and independent rise, transit, and set checks against astronomy-engine's `SearchRiseSet`/`SearchHourAngle` within the ten-minute sampling step. The suite is 772 tests. Browser check at 390×844: the Session tab built an eight-target plan with a four-direction horizon profile, saving enabled Start observing, Observe showed Ring Nebula at 33.2° with a 25.0° WNW bound and 54 minutes left, marking it observed persisted across a reload, and History showed one observed target. Screenshots of the timeline and Observe card were inspected.

**Limits.** Session times are ten-minute samples, not an ephemeris, and the schedule is a planning aid, not a guarantee. Cloud cover uses the hourly forecast, which is a model estimate, and Bortle is held constant. The order does not model mount slewing or slew time; it balances closing windows and suitability. A manually added target has no generated usable window, so the timeline shows only its planned block. Sessions and notes live only in this browser; there is no account or cloud sync. The accuracy dataset remains unlabeled.
