# AstroLens

AstroLens tells an observer **what they can realistically see from where they are standing right now**. It combines your location, a measured horizon profile, Sun/twilight geometry, Bortle light pollution, and live cloud cover into a 0–100 observing-suitability score for every object in the catalog.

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
npm run test:run   # Vitest, one pass (148 tests)
npm test           # Vitest watch mode
```

Camera, device orientation, and geolocation need **HTTPS or localhost**. `next.config.ts` allowlists private LAN ranges for development, but browsers may still refuse sensor APIs on a plain-HTTP LAN origin.

## Features

- **Ranked recommendations** (`/sky`) with a sky chart, weather adjustment, and per-object reasons.
- **Observer profile** (`/recommendations`): location, Bortle class, generated weather, saved observing sites.
- **24-sector horizon scan**: guided camera sweep with live compass, automatic capture, and background analysis.
- **SegFormer sky segmentation** in the browser, fused with a colour heuristic; agreement raises confidence, and a failed detection is never treated as open sky.
- **Camera calibration** for real altitudes: three daylight horizon references give a vertical FOV and pitch offset, so a detected skyline row becomes a physical angle with an uncertainty.
- **Capture quality scoring** (heading stability, orientation, exposure, sharpness, detection) that flags weak captures without blocking the sweep.
- **Review before saving**: every direction is checked for failed, uncertain, low-quality, uncalibrated, or unconfirmed open-sky results; nothing reaches your horizon profile until you save it.
- **Manual horizon editing** for eight directions, plus telescope comparison pages.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page |
| `/sky` | Ranked recommendations and sky chart |
| `/recommendations` | Observing profile, weather, horizon scanner and review, manual horizon, saved sites |
| `/telescopes` | Telescope configurations with detail and comparison |
| `/objects/[id]` | Object detail (statically generated for every catalog entry) |
| `/test-astronomy` | Fixed-scenario engine check with live recalculation |
| `/test-horizon` | Debug view of SegFormer masks and extracted boundaries on sample photos |
| `/accuracy` | Scanner accuracy benchmark: annotate skylines and score the pipeline |

## Scanner accuracy

Feature work has outrun evidence about field accuracy, so `/accuracy` exists to measure it: photos are cover-cropped into the scanner's 640×360 frame, you annotate the true skyline, and the page scores the shipped pipeline against it — mean absolute error, p90 error, false obstruction, missed obstruction, and detection-failure rate, plus altitude errors in degrees when you supply a reference angle from an inclinometer or survey.

The dataset lives at `public/test-images/accuracy-dataset.json` and currently ships **unlabeled**: there is no accuracy figure yet. To contribute measurements, open `/accuracy`, click along each skyline, and use **Export dataset JSON** to commit the annotated manifest.

## How it is put together

- **Next.js 16** App Router + Turbopack, **React 19**, TypeScript strict, **Tailwind CSS v4**.
- `astronomy-engine` for real sky geometry, `@huggingface/transformers` for SegFormer segmentation (ONNX WASM through ORT's proxy worker, so inference stays off the UI thread), Open-Meteo for weather.
- State is shared through `context/ObservatoryContext.tsx` and persisted to `localStorage`; horizon scans, calibration, and settings never leave the device.

`AGENTS.md` is the working guide for contributors and agents; `architecture.md` documents the design, formulas, thresholds, benchmarks, and known limitations in detail.

## Tests

Vitest runs `lib/**/*.test.ts` in a Node environment — astronomy math, visibility scoring, detection fusion, capture quality, calibration, scanning guidance, review rules, and the accuracy metrics. UI behaviour is verified through pure helpers and dedicated browser routes; there is no DOM test environment.
