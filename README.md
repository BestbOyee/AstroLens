# AstroLens

AstroLens tells an observer **what they can realistically see from where they are standing right now**. It combines your location, a measured horizon profile, Sun/twilight geometry, Bortle light pollution, live weather, lunar interference, and the selected telescope and eyepiece into a transparent 0–100 comparative suitability index for every object in the catalog.

Everything — astronomy math, image segmentation, persistence — runs in the browser. There are no API routes, no database, no auth, and no environment variables.

## Getting started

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
npm run test:run   # Vitest, one pass (356 tests)
npm test           # Vitest watch mode
```

Camera, device orientation, and geolocation need **HTTPS or localhost**. `next.config.ts` allowlists private LAN ranges for development, but browsers may still refuse sensor APIs on a plain-HTTP LAN origin.

## Features

- **Explainable recommendations** (`/sky`): one evaluation pipeline combines geometric visibility, altitude/airmass, twilight, weather, Bortle class and surface brightness, object-dependent lunar interference, transit timing, and telescope/eyepiece framing. Cards show category scores, positive factors, limitations, and a generated "Why this target?" explanation; results are grouped into best now, planetary, deep-sky, equipment-specific, and blocked/poorly positioned categories. A six-hour planning sweep reuses the same assessment model at ten-minute steps to show each target's best approximate window, peak altitude, and forecast cloud cover, plus a "Coming up" list for targets that are not usable yet; cloud cover follows the hourly Open-Meteo forecast when it covers the sample time and otherwise falls back to current conditions. Geometric blockage is a hard zero, and the index is explicitly comparative, not a probability. A preview scrubber re-evaluates the whole dashboard up to six hours ahead, using the hourly forecast for that hour when it covers the time. Targets can be saved to a browser-local observing list that survives reloads; only ids are stored, so status and scores are always recomputed for the selected time.
- **Session planner** (`/plan`): builds a chronological plan for one night from the same assessment model. Every target is sampled across the session, scheduled only when it is observable, above a configurable minimum altitude, and the Sun is below civil twilight, and given a block of at most 30 minutes. The order prefers targets whose usable window is about to close, and each entry explains why it was placed there. An altitude timeline plots target altitude, the obstruction altitude at each target's azimuth, twilight bands, and the minimum altitude; the schedule can be reordered, started as a live session with current/next target and countdown, and marked observed or skipped.
- **Observation journal** (`/journal`): record what you actually observed with the object, date and time, location, telescope and eyepiece, magnification, Bortle class, cloud cover, seeing, transparency, notes, whether you located it, and an optional sketch drawn in the browser. Entries are pre-filled from your observatory profile and current weather, can be edited or deleted, and are searchable and filterable by category, equipment, and date. Personal statistics (observations, unique objects, sessions, success rate, most observed object, most-used telescope, category and monthly counts) use recorded observations only. Everything is stored in this browser and can be exported as JSON. Optional Supabase email/password accounts add manual cloud sync of records and sketches; without the environment variables the journal stays local.
- **Recommendation-to-3D handoff**: every visible recommendation links to `/sky/3d?target=<id>`; the dome starts aimed at that target, selects it, opens its details card, and draws a gold selection ring.
- **3D sky dome** (`/sky/3d`): a lazy-loaded WebGL view in a right-handed East–Up–South frame, with drag-to-look, pinch/scroll zoom, tappable catalog objects and named stars with an in-dome details card, a keyboard-reachable object-and-star finder that centres the dome, optional bright-star and constellation names, and a ±12-hour time preview — no auto-rotation. A single-draw-call point field sizes stars by apparent magnitude; target symbols identify planets, moons, galaxies, nebulae, clusters, and the Sun, in muted green when clear of your measured horizon and muted red when blocked. The 30° altitude/azimuth grid and all camera/layer controls sit below the dome, and the measured skyline is a continuous silhouette whose top edge shows measured, interpolated, and wide-gap directions. The 143-star catalog covers bright IAU-named stars to V ≤ 3.0 plus four constellation-chain stars, so naked-eye patterns are visible without simulated stars.
- **Observer profile** (`/recommendations`): location, Bortle class, telescope and eyepiece, generated weather, saved observing sites.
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
| `/` | Landing page |
| `/sky` | Ranked recommendations and sky chart |
| `/sky/3d` | Interactive 3D dome with cardinal directions, stars, optional bright-star and constellation names, constellation lines, tappable blocked-horizon objects and named stars, the measured-horizon silhouette, a relative time preview, and an optional 30° altitude/azimuth grid (falls back to the 2D chart without WebGL) |
| `/recommendations` | Observing profile, weather, horizon scanner and review, manual horizon, saved sites |
| `/telescopes` | Representative telescope/eyepiece profiles with detail, comparison, and "Use for recommendations" |
| `/objects/[id]` | Object detail (statically generated for every catalog entry) |
| `/test-astronomy` | Fixed-scenario engine check with live recalculation |
| `/test-horizon` | Debug view of SegFormer masks and extracted boundaries on sample photos |
| `/accuracy` | Scanner accuracy benchmark: annotate skylines and score the pipeline |

## Scanner accuracy

Feature work has outrun evidence about field accuracy, so `/accuracy` exists to measure it: photos are cover-cropped into the scanner's 640×360 frame, you annotate the true skyline, and the page scores the shipped pipeline against it — mean absolute error, p90 error, false obstruction, missed obstruction, and detection-failure rate, plus altitude errors in degrees when you supply a reference angle from an inclinometer or survey.

The dataset lives at `public/test-images/accuracy-dataset.json` and currently ships **unlabeled**: there is no accuracy figure yet. To contribute measurements, open `/accuracy`, click along each skyline, and use **Export dataset JSON** to commit the annotated manifest.

## How it is put together

- **Next.js 16** App Router + Turbopack, **React 19**, TypeScript strict, **Tailwind CSS v4**.
- `three` + React Three Fiber for `/sky/3d`, dynamically imported only after a WebGL check so the 2D routes never ship the renderer.
- `astronomy-engine` for real sky geometry, `@huggingface/transformers` for SegFormer segmentation (ONNX WASM through ORT's proxy worker, so inference stays off the UI thread), Open-Meteo for weather.
- State is shared through `context/ObservatoryContext.tsx` and persisted to `localStorage`; horizon scans, calibration, and settings never leave the device. Journal records can optionally sync to Supabase when it is configured.

`AGENTS.md` is the working guide for contributors and agents; `architecture.md` documents the design, formulas, thresholds, benchmarks, and known limitations in detail.

## Cloud sync (optional)

The observation journal works without an account. To sync records and sketches to Supabase:

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the SQL editor. It creates the `observations` table with row-level security and a private `sketches` bucket with per-user policies.
3. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Restart the dev server. `/journal` then offers email/password sign-in and a manual **Sync now**.

Sync pulls remote rows, merges by id with the newest `updatedAt` winning, uploads only missing or newer records, and pushes sketches to Storage. Deleting an observation while signed in removes the cloud copy immediately. Without the environment variables every cloud feature is hidden and the journal stays local.

## Tests

Vitest runs `lib/**/*.test.ts` in a Node environment — astronomy math, visibility scoring, the recommendation model and categories, Sun/Moon/weather/airmass calculations, surface brightness, equipment and field-of-view suitability, six-hour observing-window selection, hourly-forecast parsing and nearest-hour lookup, saved-list validation and toggling, session scheduling and block ordering, observation-journal validation, filtering, and statistics, cloud-sync row mapping and merge, detection fusion, capture quality, calibration, scanning guidance, review rules, accuracy metrics, measurement provenance/rescans, the shared sky scene, the 3D catalog-object layer, the measured-horizon silhouette, the relative time preview, the altitude/azimuth grid, bright-star and constellation label selection, bright-star catalog validation, 3D object/star search, star-target derivation, camera focus, and the 3D coordinate transform (356 tests). Recommendation UI, weather-failure behavior, mobile layout, and the 3D deep link are verified in headless Chrome; they have no DOM test environment.
