# AstroLens

AstroLens tells an observer **what they can realistically see from where they are standing right now**. It combines your location, a measured horizon profile, Sun/twilight geometry, Bortle light pollution, live weather, lunar interference, and the selected telescope and eyepiece into a transparent 0–100 comparative suitability index for every object in the catalog.

Everything — astronomy math, image segmentation, persistence — runs in the browser. There are no API routes, no database, no auth, and no environment variables.

## Getting started

Requires Node **20.9 or newer** (`engines` in `package.json`).

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run dev        # Next.js dev server (Turbopack) on :3000
npm run build      # production build
npm start          # serve the build
npm run lint       # ESLint (eslint-config-next)
npm run typecheck  # next typegen, then tsc --noEmit
npm run test:run   # Vitest, one pass (590 tests)
npm test           # Vitest watch mode
```

Camera, device orientation, and geolocation need **HTTPS or localhost**. `next.config.ts` allowlists private LAN ranges for development, but browsers may still refuse sensor APIs on a plain-HTTP LAN origin.

## Features

- **Explainable recommendations** (`/sky`): one evaluation pipeline combines geometric visibility, altitude/airmass, twilight, weather, Bortle class and surface brightness, object-dependent lunar interference, transit timing, and telescope/eyepiece framing. Cards show category scores, positive factors, limitations, and a generated "Why this target?" explanation; results are grouped into best now, planetary, deep-sky, equipment-specific, and blocked/poorly positioned categories. A six-hour planning sweep reuses the same assessment model at ten-minute steps to show each target's best approximate window, peak altitude, and forecast cloud cover, plus a "Coming up" list for targets that are not usable yet; cloud cover follows the hourly Open-Meteo forecast when it covers the sample time and otherwise falls back to current conditions. Geometric blockage is a hard zero, and the index is explicitly comparative, not a probability. A preview scrubber re-evaluates the whole dashboard up to six hours ahead, using the hourly forecast for that hour when it covers the time. Targets can be saved to a browser-local observing list that survives reloads; only ids are stored, so status and scores are always recomputed for the selected time. Recommendations use the active profile's reviewed horizon: a target behind a measured obstruction is excluded from the visible lists, each card states the clearance or obstruction with its direction and data quality, and filters split best, visible, soon, and blocked targets. A blocked target also gets a sampled time when it clears the local horizon. A missing or partial scan is stated plainly instead of being treated as confirmed open sky.
- **Session planner** (`/plan?tab=session`): three modes — Plan, Observe, and History — over the same assessment model. Plan builds a chronological schedule for a chosen night, start time, length, minimum altitude, and objectives (any, deep sky, planets, Moon), using the active equipment setup and approved horizon profile; without equipment it says general observing assumptions apply. Targets are sampled across the session, scheduled only when observable, above the minimum altitude, clear of the measured horizon, and with the Sun below civil twilight, and given a block of at most 30 minutes. The order prefers targets whose usable window is about to close, and each entry explains why it was placed there. A selectable timeline shows usable windows, planned blocks, blocked periods, twilight, and cloud cover. Sessions are saved locally and keep target statuses (observed, skipped, unsuccessful, saved for later), notes, manual targets, and results. When conditions, time, location, equipment, or horizon change, the schedule rebuilds and lists why while keeping saved results and manual targets. Observe follows the current target with live altitude, azimuth, local-horizon clearance, remaining window, next target, 3D link, status buttons, and notes; it needs no GPS, camera, or orientation permission. History lists saved sessions with results, notes, and open/complete/delete actions. The existing Tonight tab remains the quick unsaved planner.
- **Observation journal** (`/journal`): record what you actually observed with the object, date and time, location, telescope and eyepiece, magnification, Bortle class, cloud cover, seeing, transparency, notes, whether you located it, and an optional sketch drawn in the browser. Entries are pre-filled from your observatory profile and current weather, can be edited or deleted, and are searchable and filterable by category, equipment, and date. Personal statistics (observations, unique objects, sessions, success rate, most observed object, most-used telescope, category and monthly counts) use recorded observations only. Everything is stored in this browser and can be exported as JSON.
- **Planetary observation** (planet sheet on `/sky`): a planet view with the current altitude and azimuth, apparent angular diameter from the physical radius and geocentric distance, illuminated fraction and phase name, magnitude, distance, elongation, and rise/transit/set for the local day. A phase disc and an eyepiece-field diagram show the planet at the selected telescope and eyepiece, with magnification, true field, exit pupil, the planet's share of the field, and a useful magnification range with plain-language notes. Saturn's ring tilt, and twilight advice for Mercury and Venus, come from the same computed geometry. Upcoming oppositions, conjunctions, and elongations for the selected planet link back to the event calendar.
- **Sky events** (`/plan?tab=events`): a twelve-month calendar of major annual meteor showers, lunar and solar eclipses, outer-planet oppositions, planet–planet conjunctions under 5°, and Mercury/Venus greatest elongations, computed for your location and measured horizon. Meteor cards give the radiant position and altitude, idealized ZHR, parent body, and Moon separation; eclipse cards give local peak altitude, phase duration, and a certified-filter warning for solar events. Each event is rated from altitude above your horizon, Moon interference, and the hourly cloud forecast when it covers the event, and marks events that fall below your horizon as not visible here rather than as worldwide announcements. Links open planetary targets in the 3D sky or hand off to the session planner.
- **Satellite passes** (`/plan?tab=passes`): ISS, Tiangong, Hubble, NOAA 19, and Terra propagated from current TLEs with SGP4 for your location. Each pass shows rise/peak/set times, maximum elevation, duration, the rise-to-set compass path, peak range, and whether it is actually visible. A pass counts as visible only when the satellite is sunlit outside Earth's shadow and your sky is dark enough; the element-set epoch and age are shown, with a warning once a TLE is more than a week old. TLEs are cached for six hours and can be refreshed manually.
- **Recommendation-to-3D handoff**: every visible recommendation links to `/sky?target=<id>`; the dome starts aimed at that target, selects it, opens its details card, and draws a gold selection ring.
- **3D planetarium** (`/sky`): a lazy-loaded WebGL view of the complete sphere in a right-handed East–Up–South frame, with drag-to-look, pinch/scroll zoom, tappable catalog objects and named stars with an in-dome details card, a keyboard-reachable object-and-star finder that centres the dome, optional bright-star and constellation names, and a ±12-hour time preview — no auto-rotation. A single-draw-call point field sizes stars by apparent magnitude, every catalog marker is drawn from one shared symbol/phase atlas in a second draw call, and every target name is drawn from one text atlas in a third; target symbols identify planets, moons, galaxies, nebulae, clusters, and the Sun, in muted green when clear of your measured horizon and muted red when blocked. Planets are drawn as phase-shaded discs whose relative size follows their apparent diameter, and the details card reports the illuminated fraction, angular size, and next opposition or elongation. The lower hemisphere is drawn under a translucent ground veil that can be toggled off, and the 30° altitude/azimuth grid and all camera/layer controls sit below the dome. Names appear for brighter stars at wide zoom and fainter ones as you zoom in, and a shared screen-space pass hides a name that would touch another; the selected object's name always stays. The measured skyline is a continuous silhouette whose top edge shows measured, interpolated, and wide-gap directions, and the details card states the selected target's local clearance or obstruction and, when blocked, when it clears. The star field is a merged catalog of **8,863 stars** to V ≤ 6.5 (plus two fainter constellation-line endpoints): curated IAU-CSN names and positions overlaid on HYG v3.8 astrometry, so every star has a Hipparcos position, magnitude, B−V colour, and — where published — Bayer, Flamsteed, spectral type, distance, and proper motion. A limiting-magnitude slider changes rendering only; the full catalog stays searchable. Stars are coloured from their measured B−V index (muted toward white), and all 88 IAU constellation line patterns come from the Stellarium modern sky culture. The finder resolves proper names, Bayer and Flamsteed designations, HIP numbers, Messier/NGC/IC identifiers, and constellation names to one record per object.
- **First run** (any route): a seven-card intro covering location, navigation mode, sky brightness and visual preset, optional equipment, horizon setup, and the planetarium. It can be skipped in one tap at any point, then a persistent "set your observing location" prompt remains until a real site is chosen. The shipped location is New York and is labelled as a placeholder, never as your sky. Settings → Preferences can replay the intro.
- **Settings** (`/settings`): a versioned, centralized settings record with collapsible Observatory, Planetarium, Navigation, Display, Preferences, Equipment, Horizon, Data & privacy, and Diagnostics sections. Observing sites are profiles: each keeps its own coordinates, elevation, Bortle estimate, notes, optional time zone, and measured horizon, and switching sites applies all of them together. Planetarium controls cover presets, limiting magnitude, star brightness/size/colour, labels, constellation lines and names, horizontal and equatorial grids, cardinal/zenith/horizon/ground references, and marker visibility by object category. Navigation controls cover manual/motion default, drag sensitivity, sensor smoothing, default field of view, initial direction, and whether search results recentre the camera. Display controls cover units, text size, high contrast, reduced motion, larger touch targets, and star-label contrast. Reset is available per section and for all settings.
- **Data & privacy** (`/settings#data`, `/privacy`): what stays in this browser, what is sent to Open-Meteo and the TLE mirror, export of every stored record, a local error log you can export for a bug report, and a one-step delete of all app data.
- **Failure surfaces**: route and global error boundaries with a retry and a way back to the sky, a custom 404, an offline banner, and a required build check that every route still prerenders.
- **24-sector horizon scan**: guided camera sweep with live compass, automatic capture, and background analysis; individual directions can be rescanned when the surroundings change.
- **SegFormer sky segmentation** in the browser, fused with a colour heuristic; agreement raises confidence, and a failed detection is never treated as open sky.
- **Camera calibration** for real altitudes: three daylight horizon references give a vertical FOV and pitch offset, so a detected skyline row becomes a physical angle with an uncertainty.
- **Capture quality scoring** (heading stability, orientation, exposure, sharpness, detection) that flags weak captures without blocking the sweep.
- **Review before saving**: every direction is checked for failed, uncertain, low-quality, uncalibrated, or unconfirmed open-sky results; nothing reaches your horizon profile until you save it.
- **Measurement provenance**: each saved direction keeps its method (scan or manual), capture time, quality, and estimated uncertainty; a rescan shows the previous value and flags a change larger than the combined uncertainty, while directions you did not rescan are preserved.
- **Manual horizon editing** for eight directions that keeps every other stored measurement intact, plus telescope comparison pages.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Tonight dashboard: conditions, top targets, next event, next visible ISS pass, quick actions |
| `/sky` | 3D planetarium with ranked recommendations; `?target=<id>` selects an object, `?planet=<id>` opens the planet sheet |
| `/plan` | Tabs: tonight's quick schedule, `?tab=session` saved sessions (Plan / Observe / History), `?tab=events` calendar, `?tab=passes` satellite passes |
| `/journal` | Observation history, statistics, saved objects, export |
| `/settings` | Observatory profiles, planetarium appearance, navigation, units, accessibility, equipment, horizon scanning and review, data controls, diagnostics |
| `/privacy` | Data handling, known limitations, and browser requirements |
| `/manifest.webmanifest`, `/robots.txt` | Install metadata and crawler rules (diagnostics are disallowed and `noindex`) |
| `/objects/[id]` | Object detail (statically generated for every catalog entry) |
| `/sky/3d`, `/planets`, `/events`, `/satellites`, `/recommendations`, `/telescopes` | Redirects to the consolidated routes; query strings on `/sky/3d` are preserved |
| `/test-astronomy` | Fixed-scenario engine check with live recalculation (linked from Settings → Diagnostics, `noindex`) |
| `/test-horizon` | Debug view of SegFormer masks and extracted boundaries on sample photos (`noindex`) |
| `/accuracy` | Scanner accuracy benchmark: annotate skylines and score the pipeline (`noindex`) |
| `/equipment` | Equipment catalog, personal equipment, and saved setups (linked from Settings → Equipment) |

## Scanner accuracy

Feature work has outrun evidence about field accuracy, so `/accuracy` exists to measure it: photos are cover-cropped into the scanner's 640×360 frame, you annotate the true skyline, and the page scores the shipped pipeline against it — mean absolute error, p90 error, false obstruction, missed obstruction, and detection-failure rate, plus altitude errors in degrees when you supply a reference angle from an inclinometer or survey.

The dataset lives at `public/test-images/accuracy-dataset.json` and now ships with four annotated frames. The first measured run (four photos, December 2026) gave a pooled mean absolute error of 20.3% of frame height and a p90 of 55.4%. Treat that as a first pass, not as field accuracy: the set is small, three frames put the skyline high in the frame, and the labels still need a person to check them. The `branches.jpg` frame is deliberately unannotated because it looks up under a roof overhang.

To contribute, open `/accuracy` and click along each skyline. Your labels are saved in the browser as you work, so a reload keeps them. Use **Export dataset JSON** and commit the file to make the annotations reproducible; **Import annotations** restores a previous export. `scripts/accuracy-grid.mjs` writes the same 640×360 crop with a percentage grid into `public/test-images/grid/` to help you read a boundary accurately (add `--halves` for a 4× zoom per half). Then run the benchmark and read the per-frame table.

What the set still needs: roughly 100–200 labelled photographs, taken with the phone held level and the horizon in the lower half of the frame, across clear, trees, buildings, mountains, cloudy, sunset and mixed conditions, plus a few directions with an inclinometer reference for the altitude check.

## Equipment

`/equipment` holds three things. **Browse catalog** is a curated set of 45 real products across telescopes, eyepieces, Barlow lenses, reducers, filters, cameras, mounts, binoculars, and accessories. **My equipment** is your own list, either added from the catalog or entered by hand. **Setups** are reusable combinations of your own items, with a compatibility check and the derived magnification, true field, and exit pupil.

Specifications are transcribed manufacturer figures in canonical units. A value that is not known for a product is left out, and catalog records were not re-fetched from their source pages in this build, so treat them as a starting point to check. Compatibility reports four states (confirmed, possible with unknowns, unknown, not compatible) from the values that exist; it never assumes a fit from a shared barrel size alone, and a mount's payload rating is a capacity, not a guarantee. Your equipment and setups are stored in this browser only.

An active setup now drives the equipment factor in the `/sky` ranking, the field indicator in the 3D dome, and the fit check in the object details card. Magnification, true field, exit pupil, focal ratio, effective focal length, resolution, and imaging scale all come from one calculation module (`lib/optics.ts`), and each value is marked approximate or theoretical. Without an active setup the representative profiles still apply.

The dome's **Field** layer draws the eyepiece's approximate true field around the view centre. It is the equipment's field, not the camera zoom: zooming the dome changes the view, not the circle. Field-stop data is used when an eyepiece publishes it; otherwise the apparent-field estimate applies and says so.

## Beta status

AstroLens is in **limited beta**. What that means in practice:

- The horizon scanner is labelled **Beta** in the interface. Its detection accuracy has not been validated against labelled field photographs, so every scanned direction must be reviewed before it is saved. Geometric blockage is always treated as blocked, never as open sky.
- Recommendation scores are comparative suitability indices, not probabilities.
- Clock times are shown in your device's time zone. When the observatory is far from that zone, the interface says how far.
- Weather, satellite elements, and the detection model are network dependencies; each degrades to a stated alternative when unavailable.
- There is no account system and no cloud sync. Export before clearing browser data.

`/privacy` carries the user-facing version of this list.

## How it is put together

- **Next.js 16** App Router + Turbopack, **React 19**, TypeScript strict, **Tailwind CSS v4**.
- `three` + React Three Fiber for the 3D view, dynamically imported only after a WebGL check so the 2D routes never ship the renderer.
- `astronomy-engine` for real sky geometry, `satellite.js` (SGP4) for satellite passes with TLEs from a public CORS mirror, `@huggingface/transformers` for SegFormer segmentation (ONNX WASM through ORT's proxy worker, so inference stays off the UI thread), Open-Meteo for weather.
- State is shared through `context/ObservatoryContext.tsx`, backed by the versioned store in `lib/appSettings.ts` and persisted to `localStorage`; the previous observatory and saved-location records are migrated once without being overwritten. Horizon scans, calibration, settings, journal records, saved observing sessions, and session notes never leave the device. There is no analytics and no remote error reporting: failures are logged locally (`lib/diagnostics.ts`) and exported by the user.
- `npm run build` is part of CI together with `npm run typecheck` (which generates Next's route types before `tsc`), `npm run test:run`, and `npm run lint`; see `.github/workflows/ci.yml`.

`AGENTS.md` is the working guide for contributors and agents; `architecture.md` documents the design, formulas, thresholds, benchmarks, and known limitations in detail.

## Catalog data and sources

| Catalog | Records | Source | Licence |
| --- | --- | --- | --- |
| Stars | 8,863 (V ≤ 6.5, plus two constellation-line endpoints at V 6.6/6.65) | Curated IAU-CSN names/positions overlaid on [HYG v3.8](https://github.com/astronexus/HYG-Database) (Hipparcos astrometry) | CC BY-SA 4.0 |
| Constellation lines | 88 patterns, 711 line stars, 696 segments | [Stellarium modern sky culture](https://github.com/Stellarium/stellarium/tree/master/skycultures/modern) | CC BY-SA 4.0 |
| Deep sky | 109 objects: 13 curated showpieces + 96 Messier objects | Curated entries plus [OpenNGC](https://github.com/mattiaverga/OpenNGC) | CC BY-SA 4.0 |
| Solar system | 9 bodies | Computed by `astronomy-engine` at request time | — |

Star records carry J2000 right ascension and declination, V magnitude, B−V colour index, HIP number, proper name, Bayer and Flamsteed designations, constellation, spectral type, distance, and proper motion where published. Missing values stay missing; the UI shows “—” rather than a guess. Deep-sky records carry J2000 coordinates, constellation, Messier/NGC/IC designations, angular dimensions, and the magnitude band (`V` or `B`) actually published. M24 (a star cloud) and M73 (an asterism) are not imported because the app has no star-cloud/asterism category; M40 is absent from OpenNGC's Messier rows.

**Epoch handling.** Catalog coordinates are J2000. `lib/starField.ts` applies each star's catalog proper motion from J2000 to the observation date, then one `Rotation_EQJ_HOR` precession/nutation rotation for the whole field, then the same `"normal"` refraction model as the rest of the app. `getDeepSkyPosition` uses the same path, so stars, deep-sky objects, and target paths agree. The bulk path is cross-checked against an independent precession-plus-`Horizon()` calculation in `lib/starField.test.ts`.

**Regenerating the data.** The committed JSON files are reproducible from the upstream releases; the scripts never invent a value:

```bash
node scripts/build-star-catalog.mjs --hyg .catalog-src/hyg_v38.csv
node scripts/build-deep-sky-catalog.mjs --openngc .catalog-src/openngc.csv
node scripts/build-constellation-lines.mjs --index .catalog-src/stellarium-modern.json
```

Each generated file records its source URL, retrieval date, SHA-256 of the input, licence, epoch/equinox, filter, and record counts. See `data/CATALOG_SOURCES.md` for the attribution notice required by CC BY-SA.

## Tests

Vitest runs `lib/**/*.test.ts` in a Node environment — astronomy math, visibility scoring, the recommendation model and categories, Sun/Moon/weather/airmass calculations, surface brightness, equipment and field-of-view suitability, six-hour observing-window selection, hourly-forecast parsing and nearest-hour lookup, saved-list validation and toggling, session scheduling and block ordering, observation-journal validation, filtering, and statistics, event-calendar geometry and visibility, planetary phase/size/equipment advice, TLE parsing and SGP4 pass prediction, detection fusion, capture quality, calibration, scanning guidance, review rules, accuracy metrics, measurement provenance/rescans, the shared sky scene, the 3D catalog-object layer, the measured-horizon silhouette, the relative time preview, the altitude/azimuth grid, bright-star and constellation label selection, merged star-catalog integrity, bulk star positions against an independent precession-plus-horizon path, star colour mapping, IAU constellation-line resolution, deep-sky import integrity, 3D object/star search, star-target derivation, camera focus, the 3D coordinate transform, marker-atlas layout, target-label atlas packing, observatory-settings and saved-site validation, versioned settings parsing and legacy migration, per-profile scientific isolation, visual presets, unit conversions, the equatorial grid, onboarding skip state, and an external reference suite that checks sidereal time, apparent solar position, and lunar phase against published Meeus values (590 tests). Recommendation UI, weather-failure behavior, mobile layout, and the 3D deep link are verified in headless Chrome; they have no DOM test environment.
