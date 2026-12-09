
"use client";

import { useState } from "react";
import LocationSelector from "@/components/LocationSelector";
import HorizonEditor from "@/components/HorizonEditor";
import HorizonScanner, {
  type HorizonScanFrame,
} from "@/components/HorizonScanner";
import WeatherPanel from "@/components/WeatherPanel";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useObservatory } from "@/context/ObservatoryContext";
import HorizonScanReview from "@/components/HorizonScanReview";
import HorizonMeasurementPanel from "@/components/HorizonMeasurementPanel";
import CameraCalibrationPanel from "@/components/CameraCalibrationPanel";
import TelescopeSelector from "@/components/recommendations/TelescopeSelector";
import { useCameraCalibration } from "@/hooks/useCameraCalibration";
import { summarizeHorizonProvenance } from "@/lib/horizonMeasurements";
import { mergeReviewedHorizonMeasurements } from "@/lib/horizonScanIntegration";
export default function RecommendationsPage() {
  const {
    location,
    setLocation,
    horizon,
    setHorizon,
    bortleClass,
    setBortleClass,
  } = useObservatory(); 

  const [scanFrames, setScanFrames] = useState<HorizonScanFrame[]>([]);
  const [targetedRescanSectors, setTargetedRescanSectors] = useState<
    number[] | null
  >(null);
  const [selectedRescanSectors, setSelectedRescanSectors] = useState<
    number[]
  >([]);
  const { calibration, setCalibration } = useCameraCalibration();

  const provenance = summarizeHorizonProvenance(horizon);

  const toggleRescanSector = (sector: number) => {
    setSelectedRescanSectors((current) =>
      current.includes(sector)
        ? current.filter((value) => value !== sector)
        : [...current, sector].sort((a, b) => a - b),
    );
  };

  const startRescan = () => {
    if (selectedRescanSectors.length === 0) return;

    setScanFrames([]);
    setTargetedRescanSectors(selectedRescanSectors);
  };

  const clearRescan = () => {
    setScanFrames([]);
    setTargetedRescanSectors(null);
    setSelectedRescanSectors([]);
  };

  const {
    weather,
    loading: weatherLoading,
    error: weatherError,
    lastUpdated: weatherLastUpdated,
  } = useCurrentWeather(
    location.latitude,
    location.longitude
  );

  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 px-4 py-5 sm:px-6 sm:py-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-500">
          AstroLens Observatory
        </p>

        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Observe
        </h1>

        <p className="max-w-2xl text-sm leading-relaxed text-gray-600 dark:text-gray-300 sm:text-base">
          Configure your observing conditions and scan your
          surroundings to help AstroLens determine which
          celestial objects are actually visible.
        </p>
      </header>

      <section className="rounded-xl border border-sky-900/30 bg-sky-950/10 p-4">
        <h2 className="font-semibold">Your observing profile</h2>

        <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
          These settings are shared with the Sky page.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-gray-500">Latitude</p>
            <p className="font-semibold tabular-nums">
              {location.latitude.toFixed(4)}°
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">Longitude</p>
            <p className="font-semibold tabular-nums">
              {location.longitude.toFixed(4)}°
            </p>
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor="bortle" className="mb-2 block text-sm font-medium">
            Light pollution level
          </label>

          <select
            id="bortle"
            value={bortleClass}
            onChange={(event) =>
              setBortleClass(Number(event.target.value))
            }
            className="min-h-11 w-full rounded-lg border bg-transparent px-3 py-2 text-base"
          >
            {Array.from({ length: 9 }, (_, index) => index + 1).map(
              (level) => (
                <option key={level} value={level}>
                  Bortle {level}
                  {level === 1
                    ? " — Excellent dark sky"
                    : level === 9
                      ? " — Inner-city sky"
                      : ""}
                </option>
              )
            )}
          </select>

          <p className="mt-2 text-xs text-gray-500">
            Bortle 1 represents the darkest skies; Bortle 9
            represents heavily light-polluted urban skies.
          </p>
        </div>
      </section>

      <TelescopeSelector />

      <WeatherPanel
        weather={weather}
        loading={weatherLoading}
        error={weatherError}
        lastUpdated={weatherLastUpdated}
      />

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold">
            Map your horizon
          </h2>

          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            Use the camera scanner for automatic estimates,
            or adjust obstruction heights manually.
          </p>
        </div>

        <CameraCalibrationPanel
          calibration={calibration}
          onChange={setCalibration}
        />

        {targetedRescanSectors === null ? (
          <>
            <HorizonMeasurementPanel
              profile={horizon}
              selectedSectors={selectedRescanSectors}
              onToggleSector={toggleRescanSector}
              onStartRescan={startRescan}
            />

            <HorizonScanner
              calibration={calibration}
              onScanComplete={(frames) => {
                setScanFrames(frames);
              }}
              onCancel={() => {
                setScanFrames([]);
              }}
            />
          </>
        ) : (
          <HorizonScanner
            key={`rescan-${targetedRescanSectors.join(",")}`}
            calibration={calibration}
            targetSectors={targetedRescanSectors}
            onScanComplete={(frames) => {
              setScanFrames(frames);
            }}
            onCancel={clearRescan}
          />
        )}
      </section>

      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer font-semibold">
          Change your observing location
        </summary>

        <div className="mt-4">
          <HorizonEditor
            profile={horizon}
            onChange={setHorizon}
          />
          <LocationSelector
            location={location}
            onChange={setLocation}
          />
        </div>
      </details>

      {scanFrames.length > 0 && (
        <section className="space-y-3 rounded-xl border p-4">
          <div>
            <h2 className="text-lg font-semibold">
              Completed scan
            </h2>

            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
              {scanFrames.length} directional images captured. Review them
              below; flagged directions come first. Accept a calibrated
              estimate, confirm open sky, or enter a verified altitude, then
              save the measurements to your horizon profile.
            </p>
          </div>

          <HorizonScanReview
            frames={scanFrames}
            previous={horizon.points}
            onSave={(measurements) => {
              setHorizon(
                mergeReviewedHorizonMeasurements(horizon, measurements)
              );
              setScanFrames([]);
              setTargetedRescanSectors(null);
              setSelectedRescanSectors([]);
            }}
            onDiscard={() => {
              setScanFrames([]);
              setTargetedRescanSectors(null);
            }}
          />
        </section>
      )}

      <footer className="border-t pt-4 text-xs text-gray-500">
        Your horizon profile contains {provenance.total} stored direction
        {provenance.total === 1 ? "" : "s"}: {provenance.scanned} scanned and{" "}
        {provenance.manual} manual
        {provenance.unrecorded > 0
          ? `, ${provenance.unrecorded} without recorded provenance`
          : ""}
        . Saving reviewed scan measurements replaces any existing point within
        7.5° of a saved direction; directions you did not rescan are preserved.
      </footer>
    </main>
  );
}
