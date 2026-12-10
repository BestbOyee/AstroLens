"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import { useState } from "react";

import CameraCalibrationPanel from "@/components/CameraCalibrationPanel";
import HorizonEditor from "@/components/HorizonEditor";
import HorizonMeasurementPanel from "@/components/HorizonMeasurementPanel";
import HorizonScanReview from "@/components/HorizonScanReview";
import HorizonScanner, {
  type HorizonScanFrame,
} from "@/components/HorizonScanner";
import { useCameraCalibration } from "@/hooks/useCameraCalibration";
import { useObservatory } from "@/context/ObservatoryContext";
import { summarizeHorizonProvenance } from "@/lib/horizonMeasurements";
import { mergeReviewedHorizonMeasurements } from "@/lib/horizonScanIntegration";

/**
 * The measured-horizon workflow: calibrate the camera, scan or rescan
 * directions, review every estimate, then merge only what was confirmed.
 */
export default function HorizonSettings() {
  const { horizon, setHorizon } = useObservatory();

  const [scanFrames, setScanFrames] = useState<HorizonScanFrame[]>([]);
  const [targetedRescanSectors, setTargetedRescanSectors] = useState<
    number[] | null
  >(null);
  const [selectedRescanSectors, setSelectedRescanSectors] = useState<number[]>(
    [],
  );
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

  return (
    <div className="space-y-4">
      <p className="text-xs text-observatory-muted">
        {provenance.total} stored direction{provenance.total === 1 ? "" : "s"}:{" "}
        {provenance.scanned} scanned, {provenance.manual} manual
        {provenance.unrecorded > 0
          ? `, ${provenance.unrecorded} without recorded provenance`
          : ""}
        . Nothing is saved until you review it.
      </p>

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

      {scanFrames.length > 0 && (
        <section className="space-y-2 rounded-xl border border-observatory-line p-3">
          <h3 className="text-sm font-semibold">
            Review {scanFrames.length} captured direction
            {scanFrames.length === 1 ? "" : "s"}
          </h3>
          <p className="text-xs text-observatory-muted">
            Flagged directions first. Accept a calibrated estimate, confirm open
            sky, or enter a verified altitude.
          </p>

          <HorizonScanReview
            frames={scanFrames}
            previous={horizon.points}
            onSave={(measurements) => {
              setHorizon(mergeReviewedHorizonMeasurements(horizon, measurements));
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

      <details className="rounded-xl border border-observatory-line p-3 group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          Edit obstruction heights manually
          <DisclosureChevron />
        </summary>
        <div className="pt-3">
          <HorizonEditor profile={horizon} onChange={setHorizon} />
        </div>
      </details>
    </div>
  );
}
