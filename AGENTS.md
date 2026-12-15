<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# AstroLens — Agent Guide

AstroLens is a mobile-first Next.js 16 web app that tells an observer **what they can realistically see from where they are standing right now**. One explainable pipeline fuses observer location, a user-measured horizon profile, Sun/twilight geometry, airmass, Bortle light pollution, live weather, lunar interference, and the selected telescope/eyepiece into a 0–100 comparative suitability index per catalog object. Everything — astronomy math, image segmentation, persistence — runs in the browser. There are no API routes, server actions, database, auth, or environment variables.

Read `architecture.md` for the full design, formulas, route table, and known issues. This file is the working guide.

## Commands

```bash
npm run dev        # Next.js 16 dev server (Turbopack) on :3000
npm run build      # production build
npm start          # serve the build
npm run lint       # ESLint (eslint-config-next)
npm run typecheck  # next typegen, then tsc --noEmit
npm run test:run   # Vitest, one pass (772 tests, ~2s)
npm test           # Vitest watch mode
```

Vitest only picks up `lib/**/*.test.ts` with `environment: "node"`. There is no DOM test environment; component behaviour is verified through pure helpers and browser routes.

`.github/workflows/ci.yml` blocks on `npm run typecheck`, tests, `npm run build`, and ESLint on every push and PR. `typecheck` runs `next typegen` first because Next 16 writes the global `LayoutProps`/`PageProps` helpers into `.next/types`, and a fresh checkout has no `.next` directory.

Sensors (camera, device orientation, geolocation) require **HTTPS or localhost**. To test the scanner from a phone on the LAN, `next.config.ts` already allowlists private ranges via `allowedDevOrigins`; still, browsers may refuse camera/motion APIs on plain-HTTP LAN origins.

## Stack

- Next.js **16.5.1** App Router + Turbopack (pinned: 16.4.0 carried a critical advisory that affected `cacheComponents`); React **19.3.0**; TypeScript strict. Node **20.9+** (`engines`).
- Tailwind CSS **v4** through `@tailwindcss/turbopack`; global import in `app/globals.css`.
- `astronomy-engine` for all real sky geometry; `@huggingface/transformers` (Transformers.js) for SegFormer sky segmentation in the browser; Open-Meteo for weather.
- `three` **0.187.0** + `@react-three/fiber` **9.8.2** for the 3D dome, loaded only when `/sky` shows the 3D view and only after a WebGL check. The renderer must consume `lib/skyScene.ts`/`lib/skyCatalogTargets.ts`/`lib/skyHorizonSilhouette.ts`/`lib/skyGrid.ts`/`lib/starLabels.ts`/`lib/constellationLabels.ts`/`lib/skyObjectSearch.ts` for scene content and object finding, `lib/skyTime.ts` for the preview offset, and `lib/skyCoordinates.ts` for EUS conversion; it must not calculate astronomy. Stars render in one `points` shader draw call, all catalog markers render from one atlas texture in a second, every target name renders from a text atlas in a third, and the observatory palette lives in the `--color-observatory-*` Tailwind v4 tokens.
- `@/*` maps to the repo root.

`next.config.ts` also enables `cacheComponents`, `partialPrefetching`, and `experimental.agentFeedback`. The two marker blocks at the top of this file are generated by `next dev` — keep them intact.

## Where things live

| Concern | File(s) |
| --- | --- |
| Shared observer state + versioned settings | `context/ObservatoryContext.tsx`, `hooks/useAppSettings.ts`, `lib/appSettings.ts` |
| Settings UI | `app/settings/page.tsx`, `components/settings/*`, `components/LocationSelector.tsx` |
| Display units | `lib/units.ts` |
| Equatorial grid | `lib/equatorialGrid.ts`, `components/sky/SkyScene3D.tsx` |
| Legacy settings migration inputs | `lib/observatorySettings.ts`, `lib/savedLocations.ts`, `lib/horizonMeasurements.ts` |
| Alt/az math | `lib/astronomy.ts`, `lib/catalogPositions.ts` |
| Horizon interpolation | `lib/horizon.ts` |
| Local horizon visibility (coverage, confidence, crossings) | `lib/horizonVisibility.ts` |
| Single-body visibility diagnostic | `lib/visibility.ts` |
| Report/ranking used by `/sky` | `lib/recommendations.ts`, `lib/recommendationModel.ts` |
| Six-hour planning windows | `lib/observingWindows.ts` |
| Hourly forecast parsing/lookup | `lib/hourlyWeather.ts`, `hooks/useHourlyWeather.ts` |
| Saved observing list | `lib/observingList.ts`, `hooks/useSavedTargets.ts` |
| Session planner | `lib/sessionPlanner.ts`, `app/plan/page.tsx`, `components/planner/AltitudeTimeline.tsx` |
| Saved observing sessions and history | `lib/observingSession.ts`, `hooks/useObservingSessions.ts`, `components/planner/SessionView.tsx`, `SessionPlanPanel.tsx`, `SessionObservePanel.tsx`, `SessionHistoryPanel.tsx`, `SessionTimeline.tsx` |
| Observation journal | `lib/observationJournal.ts`, `hooks/useObservationJournal.ts`, `components/journal/*` |
| Sky event calendar | `lib/astronomyEvents.ts`, `components/pages/EventsView.tsx` |
| Planetary observation | `lib/planetaryObservation.ts`, `components/sky/PlanetPanel.tsx` |
| Satellite passes | `lib/satellitePasses.ts`, `hooks/useSatelliteTles.ts`, `components/pages/SatellitesView.tsx` |
| Sun/twilight, Moon, airmass, weather | `lib/observingConditions.ts` |
| Angular size + mean surface brightness | `lib/targetMetadata.ts` |
| Telescope/eyepiece suitability (scoring path) | `lib/equipment.ts`, `data/telescopes.ts` |
| Optical calculation engine | `lib/optics.ts` (formulas, visual/imaging bundles, `OPTICAL_FORMULAS`) |
| Active setup → gear | `lib/equipmentGear.ts` |
| Filter advice | `lib/filterGuidance.ts` |
| Equipment performance UI | `components/equipment/EquipmentPerformance.tsx` |
| Equipment catalog model, validation, derived values, compatibility | `lib/equipmentCatalog.ts`, `data/equipmentCatalog.ts`, `data/EQUIPMENT_SOURCES.md` |
| Personal equipment, setups, versioned store | `lib/equipmentCollection.ts`, `hooks/useEquipmentCollection.ts` |
| Equipment library UI | `app/equipment/page.tsx`, `components/equipment/EquipmentLibrary.tsx`, `PersonalEquipmentPanel.tsx`, `EquipmentSetups.tsx`, `lib/equipmentFormat.ts` |
| Recommendation categories | `lib/recommendationCategories.ts` |
| Bortle → darkness factor | `lib/lightPollution.ts` |
| Per-object visibility profiles | `lib/objectProfiles.ts` |
| Catalog (curated + imported Messier) | `data/objects.ts`, `data/deepSkyObjects.ts`, `data/deep-sky-catalog.v1.json` |
| Curated bright-star overlay | `data/stars.ts` |
| Merged star catalog (HYG + IAU names) | `lib/starCatalog.ts`, `data/star-catalog.v1.json` |
| Bulk star positions + proper motion | `lib/starField.ts` |
| Star colour from B−V | `lib/starColor.ts` |
| IAU constellation line patterns | `lib/constellationLines.ts`, `data/constellation-lines.v1.json` |
| IAU constellation names/genitives | `data/constellations.ts` |
| Catalog provenance/attribution | `data/CATALOG_SOURCES.md`, `scripts/build-*.mjs` |
| Full-sphere sky scene | `lib/skyScene.ts` |
| Selected target's forward path | `lib/skyTargetPath.ts` |
| 3D catalog-object layer | `lib/skyCatalogTargets.ts` |
| 3D marker symbol/phase atlas plan | `lib/targetMarkerAtlas.ts` |
| 3D target-name text-atlas layout | `lib/targetLabelAtlas.ts` |
| 3D measured-horizon silhouette | `lib/skyHorizonSilhouette.ts` |
| 3D relative time preview | `lib/skyTime.ts` |
| 3D altitude/azimuth grid | `lib/skyGrid.ts` |
| 3D bright-star label selection | `lib/starLabels.ts` |
| 3D screen-space label collision | `lib/labelCollision.ts`, `components/sky/LabelCollision.tsx` |
| 3D constellation-label positions | `lib/constellationLabels.ts` |
| SegFormer mask + boundary | `lib/skySegmentation.ts` |
| Detection outcomes + hybrid fusion | `lib/skylineDetection.ts` |
| Capture validation + quality score | `lib/captureQuality.ts` |
| Camera intrinsics/sensor calibration | `lib/cameraCalibration.ts`, `components/CameraCalibrationPanel.tsx`, `hooks/useCameraCalibration.ts` |
| Sector priorities + guided target | `lib/scanGuidance.ts` |
| 24-sector guided scan | `components/HorizonScanner.tsx` |
| Review workflow + save gate | `components/HorizonScanReview.tsx`, `lib/horizonReview.ts` |
| Merge reviewed/manual values + provenance | `lib/horizonScanIntegration.ts` |
| Measurement provenance, uncertainty, stored-profile parsing | `lib/horizonMeasurements.ts` |
| Rescan target grouping + change comparison | `lib/horizonRescan.ts` |
| Stored-measurement panel / rescan selection | `components/HorizonMeasurementPanel.tsx` |
| Accuracy scoring + dataset format | `lib/horizonAccuracy.ts` |
| Accuracy benchmark page (annotate + score) | `app/(diagnostics)/accuracy/page.tsx`, `public/test-images/accuracy-dataset.json` |
| Stored accuracy annotations | `lib/accuracyAnnotations.ts`, `hooks/useAccuracyAnnotations.ts` |
| Annotation grids + browser checks (dev aids) | `scripts/accuracy-grid.mjs`, `scripts/browser-check.mjs` |
| Manual 8-direction horizon | `components/HorizonEditor.tsx` |
| Saved observing sites | `components/LocationSelector.tsx` |
| Planetarium loader / WebGL fallback | `components/Sky3DLoader.tsx`, `lib/webgl.ts` |
| 3D scene / controls | `components/sky/SkyView3D.tsx`, `components/sky/SkyScene3D.tsx` |
| Alt/az ↔ East–Up–South vectors | `lib/skyCoordinates.ts` |
| Camera quaternion, smoothing, pole-safe view | `lib/skyOrientation.ts` |
| Device orientation → camera quaternion, heading reference | `lib/deviceOrientation.ts` |
| Motion permission, sensor listeners, alignment | `hooks/useSkyMotion.ts` |
| Weather | `hooks/useCurrentWeather.ts`, `components/WeatherPanel.tsx` |
| Recommendation cards/conditions/equipment UI | `components/recommendations/RecommendationCard.tsx`, `ConditionsPanel.tsx`, `TelescopeSelector.tsx`, `TimePreviewControl.tsx`, `SaveTargetButton.tsx` |
| Domain types | `types/astronomy.ts` |

Routes: four primary destinations — `/` (tonight dashboard), `/sky` (the 3D planetarium, `?planet=<id>` sheet, `?target=<id>` selection), `/plan` (`?tab=tonight|session|events|passes`, where Session has Plan / Observe / History modes), `/journal` (history, statistics, saved objects) — plus `/settings` (profile, equipment, horizon, diagnostics), `/equipment` (catalog, personal equipment, setups; not in the main navigation, linked from Settings → Equipment), `/objects/[id]`, and the unlinked dev pages `/test-astronomy`, `/test-horizon`, `/accuracy`. `/sky/3d` forwards to `/sky`; `/planets`, `/events`, `/satellites`, `/recommendations`, and `/telescopes` are redirects; do not add them back to navigation.

The accuracy dataset ships four annotated frames and one deliberate blank (`branches.jpg`, a shot under a roof overhang). The first measured run (4 frames, 2026-12-14) gave a pooled MAE of 20.3% of frame height and a p90 of 55.4%; `architecture.md` §11.9 has the per-frame table. That is a first pass on 4 photos, not field accuracy: 3 of the 4 frames put the skyline high in the frame, and the labels are a first pass that a person must check. Do not quote accuracy numbers from unit tests or synthetic scenes as if they measured field performance, and do not quote the 4-frame number as the scanner's real-world error.

## Domain rules that must not be broken

- **Azimuth**: 0° = North, 90° = East, 180° = South, 270° = West, clockwise. Always normalized to `[0, 360)` before use.
- **Altitude**: degrees above the mathematical horizon; negative below it. Horizon obstructions are ≥ 0° and ≤ 90°.
- **Right ascension is in hours** `[0, 24)`; declination in degrees `[-90, 90]`. `getDeepSkyPosition` throws on out-of-range input. Catalog coordinates are J2000; the position path applies proper motion and precession, so never feed of-date coordinates to a J2000 field or vice versa.
- **One record per object.** A HYG row within 0.05° and 0.75 mag of a curated star enriches that record instead of adding a second one; an OpenNGC row within 0.05° of a curated deep-sky object is dropped. Alternative names and designations are aliases, never duplicate entries.
- **Scores are integers 0–100.** Multiplicative factors are clamped to `[0, 1]`.
- **Every optical number comes from `lib/optics.ts`.** Components, the report, and the equipment dashboard must not re-implement a formula; Phase D helpers are re-exported from there. Missing inputs return `null`, never a default.
- **Optical results are nominal.** Magnification, effective focal length, and true field are approximate; Dawes/Rayleigh and limiting magnitude are theoretical. A field-stop true field is preferred over the apparent-field estimate, and the result says which method ran.
- **Do not use focal ratio or aperture alone as a verdict.** No classification of a telescope as unsuitable, and no claim that an aperture guarantees visibility.
- **Exit pupil is only compared with the observer's pupil when that value is stored** (`eyePupilMm`, 2–8 mm). Otherwise the check is `unknown`.
- **Filters change contrast, not brightness.** Suggest them by object class, never for every target, and never as a cure for light pollution.
- **Bortle class**: integer `1–9` only; `getLightPollutionFactor` and the context validator both reject anything else.
- **A detected row is image-relative until the camera is calibrated.** A physical altitude exists only through `lib/cameraCalibration.ts` (calibrated vertical FOV + sensor pitch offset + pinhole projection). Never assume a field of view, and never feed an uncalibrated angle to a `HorizonProfile`.
- **Failed detection is never open sky and never has an altitude.** `open-sky` means no obstruction; `failed` means unknown. Calibrated altitudes are estimates with an uncertainty and need observer review before saving.
- **Geometric visibility ≠ score.** In the report, `below-horizon` and `blocked` are hard gates; `low` and `favorable` only mean the object clears geometry and can still score poorly from daylight, weather, Moon, light pollution, or equipment. `analyzeHorizonVisibility` keeps the same distinction for the legacy diagnostic.
- **Local horizon visibility is one shared layer.** `assessLocalHorizon` in `lib/horizonVisibility.ts` is the only place that turns an azimuth and altitude into a local state (`below-mathematical-horizon`, `blocked`, `marginal`, `clear`), a clearance, a direction, and a confidence label. The report, the planning sweep, the session planner, and the `/sky` selected-target card all call it; the dome silhouette samples the same `estimateHorizonAltitude`. Only stored, reviewed or manually entered points feed it — never raw segmentation output. `marginal` is a safety margin (5°, or 10° where the direction is only a wide-gap bound), not a hard gate. Confidence is heuristic data quality, never a probability. A missing profile is still a clear horizon, but the copy and `horizonCoverage` must say so. Crossing times are ten-minute samples labelled approximate, not an ephemeris.
- **An empty `HorizonProfile` means a clear horizon** (altitude 0 everywhere), not "unknown".
- **Equipment specifications are never invented.** A missing value stays missing; derived values (focal ratio, magnification, true field, exit pupil, imaging field, image scale) are computed from primary values and marked derived. True field is the apparent-field approximation, not a measured field. Compatibility has four states (`confirmed`, `potential`, `unknown`, `incompatible`) and `confirmed` needs every rule checked and passing — a shared barrel size alone never earns it. A stated mount payload is capacity, not a guarantee of imaging performance.
- **Phase D does not change scoring.** `assessEquipment` still consumes the representative `TELESCOPES`/`EYEPIECES` profiles through `settings.telescopeId`/`eyepieceId`. Activating a setup only moves those ids when the setup's personal item points at one of those shipped profile ids (`representativeSelection`); otherwise the ranking keeps its selection and the UI says so.
- **Interpolated altitudes are not measurements.** Only observer-recorded points (manual or accepted from review) carry `measurement`; `estimateHorizonAltitude` labels its source, and gaps wider than 45° are bounded by the higher neighbouring obstruction rather than interpolated. Never attach provenance to an interpolated value, and never invent an uncertainty for a manual entry that was not calibrated.

## Scoring model (keep tests in sync if you touch it)

`evaluateObservingReport` is the single pipeline for `/sky`. It positions the catalog once, computes Sun/Moon/weather once, evaluates every object (including below-horizon and blocked ones), and attaches transit/motion and equipment context. `getObservingRecommendations` is a filtered, sorted wrapper; do not add a second scoring path.

Overall index: `100 × geometric × position × sky × lightPollution × moon × equipment`. It is a comparative heuristic, never a probability.

`conditionSensitivity = 0.3 + 0.7 × lightPollutionSensitivity` (object value, else its profile) blends the airmass and twilight penalties, because a bright target keeps most of its suitability under a bright sky or a long atmospheric path while a faint diffuse object does not. The 0.3 floor keeps both penalties real for the Moon and planets.

- **Geometric** hard-zero below the mathematical horizon or at/below the measured obstruction. Above it: `0.15–0.7` when clearance < 5° or altitude is below the type's preferred minimum, `0.85–1` when favorable. Do not re-penalize altitude here; airmass owns that.
- **Position**: `1 − (1 − clamp(1 − 0.18·(airmass − 1), 0.5, 1)) · conditionSensitivity` with Kasten–Young airmass.
- **Sky**: `clamp((1 − (1 − sun.darknessFactor) · conditionSensitivity) × weather.factor, 0.02, 1)`. Weather combines cloud (`max(0.03, (1 − cloud/100)^0.75)`), humidity, wind, and model visibility. Missing weather contributes 1 and an explicit limitation.
- **Light pollution**: `1 − (1 − BortleBase)·sensitivity`; diffuse galaxies and nebulae also get `1 − 0.45·clamp((SB − 21)/2.5, 0, 1)` from their derived mean surface brightness, floored at 0.05. Star clusters are exempt because their light resolves into stars, so an average over the whole cluster does not describe their contrast. Never use integrated magnitude alone for deep-sky visibility.
- **Moon**: `1 − 0.8·illumination·sensitivity·max(0, 1 − separation/120)·(0.35 + 0.65·clamp(MoonAlt/40, 0, 1))`, floored at 0.2. Sensitivity: galaxy 0.9, nebula 0.85, cluster 0.55, star 0.25, planet 0.15, Moon 0. No penalty when the Moon is below the horizon, new, or the target.
- **Equipment**: aperture × field-framing × magnification suitability, floored at 0.1. Missing equipment contributes 1, `equipment.score = null`, and an explicit limitation. Keep it separate from geometry. When `RecommendationOptions.gear` is present (the active saved setup), `assessEquipment` uses its real specifications and object-class rules; without it the representative profiles run unchanged. Sky, weather, and the Moon are never applied in the equipment factor.

Ratings: excellent ≥75, good ≥55, fair ≥35, poor >0, unobservable 0. The Sun above the horizon is forced to 0 with a certified-filter warning. Category scores are per-factor percentages; `scoreContributions` attributes the index in model order as points removed per factor and must sum to `100 − score` (it is `null` when the solar safety override decides the index). `buildRecommendationCategories` owns best-now/planetary/deep-sky/equipment/upcoming/blocked grouping and omits empty categories.

Each recommendation also carries `localVisibility` and a `horizon` assessment (obstruction, source, clearance, direction, confidence). `filterRecommendations` in `lib/recommendationCategories.ts` filters the single report into best/visible/soon/blocked; it never re-scores. `buildObstructionCrossings` samples only geometry for blocked targets and is not a second score.

`buildObservingWindows` sweeps the next six hours at ten-minute steps and calls the same `assessTarget` per sample (Sun/Moon recomputed; Bortle held constant), returning each object's best contiguous usable window. Weather comes from `options.weatherAt(time)` when the page supplies the hourly Open-Meteo grid and otherwise falls back to current conditions; times outside the grid must return `null` rather than an extrapolated value. It is a time sweep, not a second score. Label windows approximate, not a forecast. The `/sky` preview scrubber reuses the same report and sweep at a later reference time (up to six hours, ten-minute steps) and takes weather from the hourly grid for that hour, falling back to current conditions with a visible disclosure.

`buildSessionPlan` (`lib/sessionPlanner.ts`) samples a night with the same `assessTarget`, schedules only observable targets above the configured minimum altitude while the Sun is below civil twilight, and assigns blocks of at most 30 minutes, preferring windows that are about to close. It is a scheduling layer, not a second score; keep its reasons derived from the sampled data.

Satellite passes (`lib/satellitePasses.ts`) must come from the parsed TLE through SGP4, never a hand-written schedule. Keep the TLE epoch and age visible, drop a pass that has not set by the window end, and only mark a pass visible when it is sunlit outside the cylindrical shadow model and the observer's Sun is below −6°. The passes page predicts from the start of the local day for a stable sweep, so `filterUpcomingPasses` removes every pass that has already ended before the page calls one "next visible". Use `satellite.js` 6.x: 7.x re-exports a WASM runtime that hangs the Turbopack production build.

The 3D dome attaches `phaseFraction`/`angularDiameterArcsec` from `getPlanetDiscSummary` to planet targets and draws a phase disc whose size is explicitly exaggerated; do not present it as to scale.

`getPlanetSnapshot`/`buildPlanetaryEquipmentAdvice` (`lib/planetaryObservation.ts`) power the planet sheet on `/sky`. Angular diameter must come from the planet's published equatorial radius and the computed geocentric distance; phase must come from `Illumination`, and the disc is labelled schematic. Equipment advice prefers the active saved setup (aperture, eyepiece, magnification, field, exit pupil) and only falls back to the representative profiles when no setup is active. When a setup exists but is incomplete, explain which part is missing instead of substituting another telescope. Never claim a view through the eyepiece or a measured seeing value.

`buildEventCalendar` (`lib/astronomyEvents.ts`) is the single source for the Events tab on `/plan`. Meteor showers come from the static `METEOR_SHOWERS` catalog; eclipses, oppositions, conjunctions, and elongations are computed with astronomy-engine. Never present ZHR as a predicted local count, never omit the certified-filter warning on a solar event, and never rate an event visible when its target is below the measured horizon (pass `options.horizon`). An eclipse that rises or sets during the event must be reported as partially visible, not as a single peak-altitude decision. Times follow the rest of the app and are formatted in the device time zone.

The observation journal (`lib/observationJournal.ts`, `hooks/useObservationJournal.ts`) stores self-contained records in localStorage: object name/type, equipment names, and conditions are copied at save time so history survives catalog changes. Statistics must count recorded observations only, never recommendations or planned sessions. A failed write keeps the previous records and surfaces an error instead of dropping the entry.

The saved observing list (`lib/observingList.ts`, `hooks/useSavedTargets.ts`) stores ids and save timestamps only. Never persist scores, statuses, or explanations; validate stored ids against the catalog on load and recompute everything from the current report.

- **Saved observing sessions are snapshots, not a second planner.** `lib/observingSession.ts` wraps the existing `buildSessionPlan`; it never recalculates astronomy. A rebuilt schedule must merge records by object id and keep status, notes, manual flags, manual targets, and recorded results — never reset an observed, skipped, or unsuccessful target. Filter the catalog by objectives before scheduling. Report meaningful differences between the saved `planInputs` and current inputs with `describePlanChanges`; do not silently replace the schedule. Live mode uses the shared catalog position and `assessLocalHorizon`, and must work without GPS, camera, or orientation permission. Session times are ten-minute samples, weather is the hourly forecast with current-condition fallback, and Bortle is constant; never call a session a guarantee.

The legacy `analyzeHorizonVisibility` still has its own single-body formula for `/test-astronomy`: `round(100 · altitudeFactor · darknessFactor · lightPollutionFactor · clearanceFactor)` with a hard geometric zero. Do not wire it back into `/sky`.

Tests pin the catalog counts (9 solar-system + 13 curated deep-sky + 96 imported Messier = 118 objects), Bortle factors (1 → 1, 5 → 0.6, 9 → 0.2), horizon interpolation including 0°/360° wraparound, hard geometric gates, weather/Moon/equipment monotonicity, missing-weather behavior, descending ordering, and category contents. Update tests when semantics legitimately change; never weaken them to make a change pass.

## Scanner invariants

- 24 sectors × 15°; a full scan requires all 24. A targeted rescan (`targetSectors`) requires, guides toward, and accepts captures only in the selected sectors; all other stored measurements are preserved.
- Auto-capture needs a heading stable within 4° for 700 ms; manual capture is always available. It fires for a missing sector or a flagged one (failed, uncertain, low-quality), at most once per visit: a frame captured after the current entry into that sector suppresses another automatic capture, even when its late analysis finishes while the phone is still there. Require leaving and returning to rebuild again.
- `lib/scanGuidance.ts` owns priorities: missing and failed detection = 4, uncertain = 2, low-quality (poor status or `recaptureRecommended`) = 1, pending/usable = 0. The guided target is an explicit selected sector, else the current sector if it is in the highest issue tier, else the nearest sector in that tier clockwise from the current heading (lowest index with no heading).
- Guidance is advisory: it never blocks capture, finishing, or saving. The sector grid must keep missing/failed, uncertain, and low-quality visually distinct; a flagged sector is rebuilt only once per visit, and the user can always select a sector explicitly or return to automatic guidance.
- Frames are 640×360 JPEG q0.7 data URLs; analysis runs on a separate queue with a `generation` counter that invalidates stale work on restart/cancel/unmount.
- Detection runs **both** detectors in parallel and fuses them in `lib/skylineDetection.ts`. Outcomes are `detected`, `open-sky`, `uncertain`, `failed`; never treat `failed` as open sky or use its 0% obstruction as a measurement.
- SegFormer: resize to ≤512 px, threshold mask >127, sample every second column, median boundary position. Heuristic: colour rules + 3-row hysteresis + median smoothing, ≥15% column coverage for a detected boundary.
- Classification thresholds: ≥85% all-sky columns or ≥97% sky coverage → open sky; <1% sky coverage → uncertain (not a 100% obstruction); ≤2% obstruction at ≥60% confidence → open sky.
- Fusion: both failed → failed; agreement within 12 percentage points → hybrid detected (+8 confidence); 12–25 apart → stronger candidate −10 confidence; >25 apart or open-sky vs a real obstruction → uncertain.
- Capture quality's detection factor uses the outcome: detected/open-sky 0.6→1.0, uncertain 0.3→0.6, failed 0 (score capped at 40 and status forced to poor).
- Capture must never block on inference; the queue exists precisely so the sweep stays responsive. Inference must not freeze the UI either: `lib/skySegmentation.ts` enables ONNX Runtime's WASM proxy worker before creating the pipeline, so model download/initialization and each inference run off the main thread and compass events keep flowing.
- `analyzeImagePixels` is imported by the Vitest benchmarks. Do not add browser-only top-level side effects to `components/HorizonScanner.tsx`.
- A completed scan renders the review UI inside the "Completed scan" section. Review state is owned by `lib/horizonReview.ts`: flags are failed/no-analysis, uncertain, low-quality, uncalibrated, and open-sky-unconfirmed; decisions are blank, valid `0–90°`, or invalid; invalid blocks saving; flagged-but-unmeasured directions are unresolved. Cards sort by capture severity then azimuth (stable while typing), with invalid hoisted to the top, and can be filtered to attention/ready/all.
- Saving records provenance on each accepted point: method (`scan`/`manual`), capture time, review state, capture quality, and the calibration+quality uncertainty. A stored measurement within 7.5° is replaced; every other point is preserved. A rescan review shows the previous value and flags differences larger than `max(2°, combined uncertainty)` — advisory only, never auto-applied.
- Review always requires explicit observer input. Calibrated and open-sky suggestions are offered per direction, and bulk actions fill **blank** directions only; nothing is saved automatically. If flagged directions remain unresolved, the save action opens a confirmation listing them; saving anyway is allowed (advisory flags) and remaining directions keep their existing profile values. Reviewed altitudes replace existing points within 7.5° when saved; keep them in 0–90° — `getHorizonAltitude` throws below 0°.
- Every analyzed frame gets a `CaptureQuality` from `lib/captureQuality.ts`: weights are detection 35%, heading stability 20%, sharpness 20%, exposure 15%, orientation 10%; status is good ≥75, fair ≥50, poor <50, and poor sets `recaptureRecommended`. Heading stability uses the last 1 s of orientation samples (deviation ≤5° good, ≥25° bad; rate ≤12°/s good, ≥80°/s bad). Quality is advisory only: it must not block finishing a scan or be converted into a horizon altitude.
- Calibration is measured from three horizon references (centre 50%, upper 20%, lower 80%). Centre fixes the sensor pitch offset, upper solves the vertical FOV of the 16:9 capture, lower verifies the fit. It is per device/browser and per capture aspect ratio. A frame's `cameraPitchDegrees` uses `beta`/`gamma` only; calibrated altitude is computed after detection and stored on the frame, never inside the fusion result.
- The scanner must request camera + motion separately from calibration; calibration is optional and scanning still works without it (altitudes just stay unavailable).

## 3D sky invariants

- **Frame:** `+X` east, `+Y` zenith, `−Z` north (`+Z` south); `lib/skyCoordinates.ts` is the only alt/az ↔ vector conversion. This right-handed frame is required for Three's camera; a Y-up frame with north `+Z` is left-handed and renders the sky mirrored east–west. Radius is visual, never a physical distance.
- **Renderer never computes astronomy.** Stars and catalog objects come from `getBodyPosition`/`getDeepSkyPosition` through `buildSkyScene`/`buildCatalogTargets`, then get converted by `skyCoordinates`. The measured silhouette comes from `buildHorizonSilhouette`; the renderer must not re-interpolate the profile, invent geometry between directions, or promote interpolated spans to measurements.
- **Time preview is relative and ephemeral.** `SkyView3D` sends its ±12-hour preview date through the same scene builders; it must not mutate the observer's saved settings, claim the preview is an observation time, auto-advance, or bypass `lib/skyTime.ts` when clamping/labelling the offset.
- **The equipment field ring is not the camera zoom.** `equipmentFieldDegrees` draws a circle whose angular radius is the eyepiece's true field around the view centre, oriented with the camera. It must never feed `fov`, and zooming the dome must not resize it; the HUD says when the field is wider than the view. The toggle is component state, not a saved preference.
- **The grid is navigation only.** `lib/skyGrid.ts` uses the same altitude/azimuth frame as the stars, stays off by default, and must not be presented as measured obstruction geometry or a second coordinate system.
- **Target taps must not eat camera drags.** Catalog markers need a touch-sized hit area and open the in-dome details card only for taps; the card's link goes to `/objects/[id]`. Defer pointer capture until movement proves a drag, and never select from a gesture that moved the view.
- **Catalog markers and their names are one draw call each.** `lib/targetMarkerAtlas.ts` assigns each target a symbol cell or a deduplicated phase-disc cell, and `SkyScene3D` draws them all from one atlas with one `points` field. `lib/targetLabelAtlas.ts` shelf-packs the measured names into one text atlas, and one instanced quad field draws every label, billboarded in view space. Marker picking reuses the marker field with a hit radius derived from the current FOV and viewport height, so a marker stays a 44 px-equivalent target; label picking tests a per-label screen rectangle with the same 44 px floor. Neither layer may become a per-object sprite (only the selected target's ring is still one), and a large catalog must not add marker or label draw calls. Both atlases are cached by signature (`markerAtlasSignature`, `labelAtlasSignature`) because the scene rebuilds its target list every minute: a refresh must not redraw or re-upload an unchanged texture.
- **Never end a drag on `lostpointercapture`.** A touch pointer starts with implicit capture on the canvas, so calling `setPointerCapture` on the wrapper at the drag threshold fires `lostpointercapture` immediately. Treating that as a pointer-up ended every touch drag after one move (desktop mouse has no implicit capture, so it looked fine). End on `pointerup`/`pointercancel` only, and verify touch with real CDP touch events, not mouse simulation.
- **The Sky view and planet selection live in the URL** through `lib/urlState.ts` (`useSyncExternalStore`). Do not read `window.location` in a `useState` initializer: the server renders the dome's loading state, the client would render the planetarium, and hydration fails.
- **The object finder searches the rendered scene.** `searchSkyTargets` must receive `scene.targets` plus `buildStarTargets({ stars: scene.stars, horizon })` — which now cover both hemispheres — and must not invent objects or bypass `focusViewOnTarget`'s pitch clamp. Star targets reuse the shared scene positions and stay out of `scene.targets`, so the dome never draws a second marker on a star. Star targets carry precomputed `searchName`/`searchText` keys for the proper name, Bayer and Flamsteed designations, HIP number, and constellation; object targets carry the same keys for their name, aliases, Messier/NGC/IC designations, and constellation. Selecting a result opens the details card and pans the camera (a sub-horizon result aims below 0°); star cards omit the `/objects/[id]` link, and the finder's input/result rows stay at least 44 px tall.
- **The target path is a sampling, not an ephemeris.** `lib/skyTargetPath.ts` samples the selected target forward four hours at 15-minute steps through the same position function that placed its marker, then reports the interpolated time it reaches the mathematical horizon and the time the measured profile starts hiding it. The dome receives the route's samples and only projects them; never compute the path in a renderer, extend it past the preview window, or call the interpolation an observed track. A crossing is only reported when it happens inside the window, and the measured-horizon crossing is only reported when the obstruction there is real (above ~0.5°), so a clear profile does not get a second "sets" line. Each sample also carries the measured obstruction at its azimuth; do not resample the path, interpolate a profile in the renderer, or claim a physical terrain shape.
- **Centring pans; it does not teleport.** Choosing a target (finder, card **Center**, star finder) interpolates yaw/pitch along the shortest arc (`shortestAzimuthDelta`/`interpolateViewAngles` in `lib/skyCoordinates.ts`) for 280–700 ms with cubic easing. The current angles must be pinned to the new selection before the selection state changes, or the target's focus view snaps the camera on the next render. Face north and Zenith use the same pan (they keep the current selection and its card open), and **C** recentres the selected target while the dome has keyboard focus; arrow keys stay immediate. A pointer drag cancels the pan, and `prefers-reduced-motion` jumps straight to the destination. Do not animate through the sensor path or move objects to meet the camera.
- **Named stars are dome-pickable without a second marker layer.** The star field's single `THREE.Points` object owns picking; derive its threshold from the current FOV and viewport height so the target stays 44 px-equivalent, and resolve the hit index through `starTargets`. A visible star label may select the same star. Never open a star card for a star marked `blocked`, never let a drag select, and never draw invisible per-star hit sprites that duplicate the field.
- **Star labels are catalog facts, revealed by zoom.** Use `selectLabeledStars` with `labelMagnitudeLimitForFov(fov)` and the visible shared scene; the wide field labels to V ≤ 1.5, mid zoom to 2.0, and the narrow field to 2.5. Never invent a name or label a star below the horizon. Names stay off by default and render beneath the silhouette fill, matching the star layer's occlusion. A visible label selects its catalog star through the same blocked-star guard as a point tap. The selected star is always labelled, even below the label limit or below the horizon. All visible names go through `resolveLabelCollisions` from `lib/labelCollision.ts`: keep the selected target/star pinned, then place target names before star names (brighter first) before constellation names. A dropped label is hidden and not tap-selectable, but the star/target record stays; the pass never changes a position, the catalog, or the magnitude/FOV thresholds.
- **Constellation labels belong to visible patterns.** Use `buildConstellationLabels`; a label needs at least two visible catalog stars, must deduplicate chain names, and must not use a fixed catalog point or imply that an invisible pattern is overhead. With all 88 IAU patterns, `SkyView3D` keeps only the 12 best-populated visible labels; the rest would cover the sky in text.
- **Blocked objects stay visible.** The 3D target layer includes every catalog object above the mathematical horizon and marks measured-horizon obstructions in muted red; never silently drop a blocked object or invent geometry for the obstruction. The selected-target card shows the route's `assessLocalHorizon` summary and, for a blocked target, its sampled clearing time; the legend counts only above-horizon objects hidden by the profile, so it matches the Blocked filter.
- **The Moon is drawn at its real phase, and the Sun is not a star marker.** `buildCatalogTargets` attaches the Moon's illuminated fraction, phase name, and apparent diameter from `getMoonDiscSummary` (the same lunar conditions the report uses), so the dome can draw a phase disc instead of a generic target dot. The disc size is symbolic and the lit limb is a drawn convention (waxing right, waning left for a northern non-mirrored view). Never draw a phase for the Sun, keep its solar symbol and certified-filter warning, and keep the dome's planetary sheet `type === "planet"` only — its fallback would otherwise open Jupiter for the Moon.
- **The segmentation runtime is lazy too.** A static `import` of `@/lib/skySegmentation` puts `@huggingface/transformers` + ONNX Runtime (~530 KB) into the initial bundle of every route, because the scanner is reachable from `/settings` and `/accuracy`. Go through `loadSegmentationModule()` in `HorizonScanner` and read model status from `@/lib/segmentationStatus` (no heavy imports). Preloading stays behind the `IntersectionObserver` that watches the scanner, and the 530 KB chunk must not appear in the network panel of `/`, `/sky`, or `/settings` until the scanner is scrolled into view.
- **The 3D view is lazy and optional.** It must keep `ssr: false` in a client component (Next 16 rejects it in server components), check WebGL before importing `SkyView3D`, and degrade to an explanatory panel with no chart fallback. Three must not appear in the initial `/sky` bundle, which is why the loader is still a dynamic import inside the route.
- **Camera at the observer, no auto-rotation.** Yaw is clockwise from north, pitch is above the horizon and clamped to ±90°. The camera quaternion is `Ry(−yaw)·Rx(pitch)`, which stays defined at the poles; do not go back to `lookAt` with a fixed up vector, or the zenith becomes unreachable and ambiguous. Orbit-around-a-target controls are wrong for this dome. Resets are explicit (north/zenith).
- **The sphere is complete, including the ground.** Yaw spans 360° and pitch spans ±90°, with a horizon ring, quadrant ticks, cardinal labels, a zenith reference, and the measured silhouette in every direction. `buildSkyScene` and `buildCatalogTargets` must keep stars and objects on both hemispheres; do not reintroduce a `altitude > 0` filter. Sub-horizon content is visually subordinate: a translucent lower-hemisphere veil (not terrain), dimmed stars, and reduced marker opacity. Never delete a sub-horizon object, invent ground geometry, or treat the veil as measured terrain.
- **Motion view is opt-in and never rewrites astronomy.** `hooks/useSkyMotion.ts` requests permission from a click (iOS requires a gesture), listens to `deviceorientationabsolute` and `deviceorientation`, and writes a camera quaternion into a ref. `lib/deviceOrientation.ts` implements the W3C `Rz(alpha)·Rx(beta)·Ry(gamma)` rotation, converts earth E-N-U into the scene frame, and applies `screen.orientation.angle`; it is the only place device angles become a camera. Sensor readings must not re-render the scene per event, rotate stars/targets/horizon geometry, or replace the manual view: the smoothed quaternion feeds `CameraOrientation`, which also keeps drag (not pinch or taps) out of the sensor's way. The HUD must say whether the view is motion or manual, and the sensor heading must not be described as true north without alignment.
- **Compass references differ by platform.** iOS reports `webkitCompassHeading`; Android can report an absolute alpha; both may follow magnetic north. Prefer the absolute alpha when present, correct a plain event to the compass heading via `headingCorrectionDegrees`, and expose **Align north** so the user can declare the current aim north. Apply corrections by rotating about the world vertical (`rotateAboutVertical`), never by editing alpha. Smoothing uses quaternion slerp with shortest-arc wrapping and a capped angular speed (`smoothQuaternion`), so 359°→1° is a 2° step and a compass jump cannot teleport the camera. Alignment is a sensor correction, not a measurement of the sky.
- **One sky, one renderer.** `SkyView3D` consumes `buildSkyScene` from `lib/skyScene.ts` and the merged catalog in `lib/starCatalog.ts` (8,863 stars); the 2D chart was removed in Phase A and must not return as a fallback or a second view. Do not add a separate star table, duplicate GMST math, or compute refraction in a renderer. Positions come from `getStarFieldPositions`, which applies catalog proper motion and one precession rotation for the whole field; the renderer only projects altitude/azimuth. The limiting-magnitude slider filters rendering, never the catalog or search, and a selected star is always included even when fainter than the limit. Constellation segments connect catalog stars across the sphere using the 88 IAU line patterns in `lib/constellationLines.ts`; labels use only the above-horizon members.
- **Honest environment geometry.** The scanner measures an angular profile, not tree/building shapes. `buildHorizonSilhouette` samples `estimateHorizonAltitude` and the renderer draws that continuous angular surface with provenance colors; uncertainty caps appear only where a measurement recorded an uncertainty. Never invent foliage or interpolate a confidence interval.

## State and storage

- `localStorage["astrolens-settings-v2"]` — the versioned record from `lib/appSettings.ts`: `{ version: 2, profiles, activeProfileId, defaultProfileId, location, horizon, bortleClass, locationConfirmed, telescopeId, eyepieceId, preferences }`. Profiles carry their own coordinates, elevation, Bortle class, horizon, notes, and optional time zone. The active profile is authoritative for the scientific inputs; `preferences` is split into `planetarium`, `navigation`, `units`, and `accessibility`. Validate every field independently and fall back per-field. `locationConfirmed` is `false` for the shipped New York default and only turns true when the observer sets a site; `/` shows a setup prompt while it is false.
- `localStorage["astrolens-observatory-settings"]` and `localStorage["astrolens-saved-locations"]` — legacy inputs read only when the v2 key is absent. `migrateLegacySettings` writes the v2 key and never rewrites or deletes the old ones. Do not add new writes to these keys.
- `localStorage["astrolens-onboarding-v1"]` — ISO timestamp once the intro is finished or skipped; `useOnboardingStatus` reads it through `useSyncExternalStore` and `reopenOnboarding()` clears it.
- `localStorage["astrolens-diagnostics-v1"]` — the last 20 client errors (`lib/diagnostics.ts`). Path only, never query strings; no location, journal, or saved-object data. Export is user-initiated from Settings → Data & privacy.
- `localStorage["astrolens-equipment-v1"]` — Phase D personal equipment and setups: `{ version: 1, items, configurations, activeConfigurationId }`. Items copy catalog specs at add time (`specsAreCustom` marks user-entered or overridden values); configurations reference personal item ids only. Parsed by `lib/equipmentCollection.ts#parseEquipmentCollection` (bad items dropped, dangling references cleared, one default enforced) and read through `useEquipmentCollection` (`useSyncExternalStore`). Shared catalog data stays in `data/equipmentCatalog.ts`; a catalog id inside a personal item is not an ownership claim.
- `localStorage["astrolens-accuracy-annotations-v1"]` — accuracy-benchmark labels, `{ version: 1, annotations: { [entryId]: points | null } }`. `null` is a tombstone for an entry the observer cleared. Parsed per entry by `lib/accuracyAnnotations.ts` and read through `useAccuracyAnnotations` (`useSyncExternalStore`); one bad entry is dropped, never the whole record. Only annotations are stored — images and conditions stay in the JSON manifest.
- `localStorage["astrolens-equipment-v1"]` gained an optional `eyePupilMm` (2–8 mm, validated on load, cleared by an empty field). It is an observer parameter, not a product, and the exit-pupil check stays `unknown` without it.
- `localStorage["astrolens-camera-calibration"]` — `CameraCalibration` v1; parsed/validated by `lib/cameraCalibration.ts#parseCameraCalibration` and exposed through `useCameraCalibration` (`useSyncExternalStore`, so hydration is safe). Reject unknown versions or a changed capture aspect ratio.
- `localStorage["astrolens-observing-sessions-v1"]` — `{ version: 1, sessions }` from `lib/observingSession.ts`. `parseSessionStore` accepts a bare array as a legacy store, rejects unknown versions, validates every field independently, drops unknown object ids and duplicate session ids, rejects invalid or reversed times, and caps history at 50. A failed write keeps the previous sessions and surfaces an error. Exposed through `useObservingSessions` (`useSyncExternalStore`).
- Defaults: NYC `40.7128, −74.006, 10 m`, empty horizon, Bortle 6, naked eye (`telescopeId: null`), 25 mm eyepiece, observer preset, 6.0 limiting magnitude, 75° FOV, manual navigation, light-years, normal text, no forced contrast or reduced motion.
- **Presentation preferences never touch science.** Changing star colour, units, text size, labels, grids, or object visibility must not mutate `location`, `horizon`, `bortleClass`, equipment, or any catalog record. `updatePreferences` is the only path for appearance/accessibility; profile setters are the only path for scientific inputs.
- Every localStorage read is defensive; follow that pattern for any new persisted shape. Add a field ⇒ validate it on load and fall back per-field, never wipe the whole record.
- Deleting all data from Settings clears every `astrolens-*` key and reloads, because the observatory provider would otherwise write its in-memory state straight back.

## First run and failure surfaces

- **Onboarding is skippable and shown once.** It is mounted in the root layout, renders nothing until the client reads storage, closes on Escape, and writes the completion key on skip as well as on finish. Never make a step mandatory, and never re-show it after completion.
- **The default location is a placeholder.** Anything that presents the sky must not do so as if New York were the observer's site; the setup prompt on `/` and step 2 of the intro exist for this reason.
- **Error boundaries belong to the app, not Next.** `app/error.tsx` keeps the navigation (the root layout is outside the boundary), `app/global-error.tsx` must render its own `<html>`/`<body>` and inline styles, and both record to the diagnostics log. `app/not-found.tsx` replaces the default 404.
- **Times are device-local and say so.** `components/TimeZoneNote.tsx` warns when the observatory's longitude is two or more hours from the device offset. Do not convert to a site time zone without a real time-zone database.
- **Settings is an accordion index, and its fragment opens a section.** Put each section id on the `<section>`, not inside the `<details>`: `/settings#location`, `#planetarium`, `#navigation`, `#display`, `#preferences`, `#equipment`, `#horizon`, and `#data` are linked from the sky, the error page, onboarding, the privacy page, and the `/telescopes` redirect. `useUrlHash()` reads the fragment through `useSyncExternalStore`, so deep links open the right card on first render; never initialise that state from `window.location` or add a hash-reading effect.
- **Metadata for client pages goes in a route `layout.tsx`.** A `"use client"` `page.tsx` cannot export `metadata`; `/sky`, `/plan`, `/journal`, and `/settings` have a small server layout for it, and the diagnostics pages live in `app/(diagnostics)/` with `noindex`.

## Verification expectations

- Start with `npm run lint` and `npm run test:run` for changes to `lib/` scoring, horizon, or segmentation helpers. Lint passes with only three deliberate data-URL `<img>` warnings; do not silence them with suppressions or config downgrades, and do not add new errors. Stored settings and saved sites are read through `useSyncExternalStore` rather than hydration effects, so they keep lint clean.
- Recommendation changes should also exercise the pure helpers (`lib/recommendationModel.test.ts`, `lib/observingConditions.test.ts`, `lib/equipment.test.ts`, `lib/recommendations.test.ts`, `lib/observingWindows.test.ts`). In the browser, check a card's telescope change, a Bortle change, a weather-failure banner with cards still present, the six-hour "Coming up" planning list, saving a target and reloading to confirm it persists, `/plan` generating a schedule and reordering it, `/journal` saving an observation with a sketch and reloading to confirm it persists, and `/sky?target=<id>` opening the target card with a selected ring. Optical changes must also run `lib/optics.test.ts` (hand-computed references), `lib/equipmentGear.test.ts`, `lib/filterGuidance.test.ts`, and `lib/gearAssessment.test.ts`. Scan integration must also run `lib/horizonVisibility.test.ts` (coverage, margin, confidence, crossings, silhouette parity) and `lib/scanRecommendations.test.ts` (reviewed-scan blocking, profile replacement, no scan, partial coverage, location profiles, later windows, filters). Session changes must also run `lib/observingSession.test.ts` (form times, objectives, merge preservation, change reasons, versioned storage and migrations, horizon-blocked scheduling, and independent rise/transit/set checks against astronomy-engine). The current 772 tests do not cover the DOM or WebGL; verify the equipment field ring and card in a browser with an activated setup, check the `/sky` filters and blocked clearing line with a stored horizon profile, and check saving a session, marking a target observed, reloading, and finding it in History on `/plan?tab=session`.
- `scripts/browser-check.mjs` drives a local Chrome over the DevTools protocol for the checks jsdom cannot do: `accuracy` (runs the benchmark and prints the table), `sky` (motion headings and a touch drag), `settings` (section anchors, text size, high contrast), and `dump <path>`. Start `npm run dev` and Chrome with `--remote-debugging-port=9222 --headless=new --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, then run a command. It is a developer aid, not CI.
- Motion view cannot be verified by unit tests alone. `lib/deviceOrientation.test.ts` cross-checks the camera axis against the W3C rotation matrix, and `lib/skyOrientation.test.ts` pins pole behaviour and shortest-arc smoothing. Emulated checks (2026-12-14, headless Chrome 390×844, synthetic `deviceorientationabsolute` events with beta 85) put alpha 0/90/180/270 at N/W/S/E as the convention requires, left the heading unchanged under a sensor-driven view with no target card opened, and moved the heading (90° E → 73° ENE) in a six-step touch drag after **Stop motion**. The same run logged one `THREE.Clock` deprecation warning and no errors. In a browser, dispatch synthetic `DeviceOrientationEvent`s (absolute, alpha 0/270/180/90 with beta 90) and confirm the HUD follows the cardinal directions; then check a rotated `screen.orientation`, the zenith/nadir, the denial and no-reading fallbacks, and that a drag does not move a sensor-driven view. Real phone hardware, iOS permission prompts, magnetic interference and HTTPS behaviour still need physical devices; do not claim them from emulation.
- For page/component changes, load the route against `npm run dev` (or `npm run build` + `npm start`) and check for the Next error overlay / "Application error" in the HTML. All routes currently render, and unknown object ids return the 404 page.
- For the 3D view, verify the WebGL context and drag/reset behaviour in a real browser; headless Chrome needs SwiftShader flags (`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). Also confirm `/sky` still loads **no** chunk containing Three. Dismiss onboarding (set `astrolens-onboarding-v1`) before driving the dome: the modal correctly blocks touch, and a drag test that skips this will report a false failure.
- For release-facing changes, also check: fresh profile shows the intro once and the setup prompt on `/`; a denied geolocation still permits manual coordinates; offline shows the banner while local views keep working; `/robots.txt` and `/manifest.webmanifest` render; diagnostics carry `noindex`; and a thrown client error lands on `app/error.tsx` with the navigation intact.
- Coordinate fields are text inputs with `inputMode="decimal"` and commit on blur/Enter. Never go back to a controlled `type="number"` plus `onChange` parse: an intermediate `-` or `51.` is rejected, and west longitudes become impossible to type.
- The heavy paths (`/test-horizon`, the first scan) download the SegFormer model from the Hugging Face CDN; a sandbox without network will fail there and that failure is expected, not a regression.
- Do not run `npm run dev` and `npm run build` simultaneously (both fight over `.next`).

## Known traps and unfinished work

- **Next 16 `params` is a Promise.** `app/objects/[id]/page.tsx` uses `const { id } = await params` and types `params` as `Promise<{ id: string }>`. Do not destructure it synchronously in new dynamic routes. The page also exports `instant = false`: its whole body comes from the route id, so there is no shared shell to prefetch, and without the opt-out Next logs an instant-navigation error on every object page.

1. **Seven 0-byte placeholder files** are committed (`components/{HorizonProfile,ObjectCard,RecommendationList,TelescopeSelector,VisibilityScore}.tsx`, `data/constellations.ts`, `lib/weather.ts`). Don't assume they export anything. The real selector is `components/recommendations/TelescopeSelector.tsx`.
2. **`lib/deepSky.ts` is dead duplicate logic**; prefer `lib/catalogPositions.ts` / `lib/astronomy.ts`. `types/astronomy.ts` also retains older `WeatherConditions`/`VisibilityResult` shapes used only by legacy diagnostics.
3. **Recommendation scores and equipment are illustrative heuristics.** Never present the 0–100 index as a probability. Surface brightness is derived from integrated magnitude and published angular size for catalog galaxies, nebulae, and clusters, and is unavailable for objects without reliable dimensions; telescope/eyepiece profiles are representative, and the 52° apparent field is an approximation. Weather is an Open-Meteo model forecast, not an on-site measurement. Keep measured, estimated, and heuristic language distinct.
4. **One dark theme.** `<html>` carries `dark` and `globals.css` defines `@custom-variant dark (&:where(.dark, .dark *))`, so every `dark:` utility is always active. New UI should use the `observatory-*` tokens; do not add `prefers-color-scheme` branches or light-only palettes.
5. **Open-sky and fusion thresholds are heuristic**: the 85%/97% coverage cutoffs and 12/25-point agreement tolerances are tuned on synthetic scenes. Re-tune against annotated real photographs (clouds, night skies, reflective buildings) before treating them as calibrated.
6. **Camera calibration has model limits**: it assumes a pinhole lens (no distortion), a level roll while recording references, a visible true horizon, and a linear tilt sensor. The 16:9 capture is a centre crop, so the solved FOV is the crop's FOV, not the sensor's. Altitude uncertainty (sensor + reference check + boundary spread + roll) is heuristic, not a statistical interval. Night captures and very wide lenses are still usable but less accurate.
7. **Review acceptance has no undo.** Saving merges accepted values and clears the scan frames; there is no revision history or in-app undo (the horizon can still be edited manually). The confirmation gate covers unresolved flags only, not whether an accepted calibrated altitude is correct. The displayed uncertainty remains an estimate.
8. **`new Date()` in a client component breaks prerendering.** With `cacheComponents`, Next 16 fails the build with "encountered the unstable value `new Date()`" if a client component reads the clock during render. Read it at module scope and expose it through `useSyncExternalStore` with a server snapshot (see `components/TimeZoneNote.tsx`, `hooks/useNow.ts`).
9. **Data-URL previews use `<img>` deliberately.** Three `@next/next/no-img-element` warnings remain for scanner-review thumbnails; `next/image` cannot optimize a base64 capture, so these are accepted rather than suppressed. All `react-hooks/set-state-in-effect` errors are gone: stored settings, saved sites, the sky clock, and camera calibration read through `useSyncExternalStore` with deterministic server snapshots.
10. **Motion view still needs field verification.** The orientation transform follows the W3C convention and is tested against its matrix, but no emulator can confirm a particular phone's compass sign, magnetic declination, screen-angle timing, or iOS permission behaviour. Treat the first real-device reading as unverified until Align north has been used, and keep the manual view fully functional. The planetarium now covers the complete sphere: dome, horizon ring, cardinal labels, zenith reference, a magnitude-scaled star field on both hemispheres with sub-horizon dimming, optional bright-star and constellation names for above-horizon stars, constellation lines, category-specific target markers with a below-horizon style, an in-dome details card with a Center action, a keyboard-reachable finder for catalog objects and named stars, direct dome selection for named stars, a measured-horizon silhouette, collapsible layer controls, an optional 30° grid, and an opt-in motion view that aims the camera with the phone's orientation while keeping every object at its calculated position. There is no time animation. `app/sky/page.tsx` owns the scene, the time offset, and the selection; `SkyView3D` is the only sky renderer, so do not reintroduce a second clock or a second 2D chart. `?target=<id>` is the selection; links use `/sky?target=<id>` to aim the camera, select the target, open its card, and draw a gold ring, and a target that arrives while the dome is already mounted is applied too. A sub-horizon target has a scene entry and is dimmed below the ground veil; never go back to "nothing is drawn" for it. The signed ±12 h time preview is shared and not saved, and it does not change the observer profile. The silhouette is an angular sampled surface, not a 3D reconstruction, and uncertainty is only shown at recorded directions. Selecting a target draws its next four hours as a dashed gold arc with a dot per hour for above-horizon samples, plus a one-line set or measured-horizon time in the details card. The star field is the merged 8,863-star catalog (V ≤ 6.5 plus two constellation-line endpoints), with a render-only limiting-magnitude slider; the full catalog stays searchable by proper name, Bayer/Flamsteed designation, HIP number, and constellation. Do not simulate missing stars.

11. **Catalog data is imported, not invented.** Stars come from HYG v3.8 (CC BY-SA 4.0), constellation lines from the Stellarium modern sky culture (CC BY-SA 4.0), and Messier objects from OpenNGC (CC BY-SA 4.0). Keep `data/CATALOG_SOURCES.md` and the generated `source` blocks with any redistribution. Regenerate with the scripts in `scripts/`; never hand-edit the JSON. M24 (star cloud) and M73 (asterism) are deliberately absent because the object model has no such category, and M40 is not in OpenNGC's Messier rows. Deep-sky magnitudes use the published band (`V` or `B`); do not relabel a B magnitude as V. HYG's `proper` column includes some unofficial double-star component names, but those rows are excluded with the secondary components.
12. **Labels use a greedy screen-space pass, not a perfect layout.** The magnitude/FOV thresholds choose candidates, then `lib/labelCollision.ts` drops a label whose padded rectangle touches one already kept. Selected labels are pinned; target names beat star names, and brighter stars beat fainter ones. Do not claim overlap-free labelling for off-screen or timing-dependent content, and do not hide a label by removing its data.
13. **Constellation search is alias-based.** Typing a constellation name returns its catalog stars (brightest first), not a constellation object with its own card. There is no constellation boundary geometry; the 88 line patterns are associations, not IAU area boundaries.

## Style

- Default to client components for anything interactive (`"use client"`), as the existing pages do; server components stay minimal (`layout.tsx`, the object page).
- Keep `lib/` pure and unit-testable; keep canvas/media/sensor access in components or `skySegmentation.ts`.
- Tailwind utility classes inline, mobile-first (`min-h-11`/`min-h-12` touch targets, `sm:`/`md:` breakpoints, `env(safe-area-inset-bottom)` in the nav). No CSS modules, no styled-components, no component library.
- Format angles with one decimal and degree signs in the UI, matching existing copy; keep user-facing caveats about uncalibrated estimates, altitude uncertainty, and non-guaranteed visibility.
- Chrome uses the `observatory-*` tokens only: cards are `bg-observatory-900` on `border-observatory-line`, body copy is `text-observatory-text`/`text-observatory-muted`, and the primary CTA is `bg-observatory-gold` with `text-observatory-950`. Do not reintroduce `gray-*`, `slate-*`, or `sky-*` for surfaces, text, or buttons; amber/emerald/orange/`observatory-blocked` stay reserved for status. A bare `border` inherits `currentColor` and draws a bright outline, so always pair it with a border color.
- Disclosures hide the native marker with `list-none [&::-webkit-details-marker]:hidden` and render `<DisclosureChevron />` inside the summary, which rotates via the enclosing `group` on `<details>`. Do not mix native triangles with chevrons on the same surface.
- No new dependencies for things `astronomy-engine`, `Intl`, or plain React already cover.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
