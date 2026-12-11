import type { HorizonAltitudeSource } from "@/lib/horizon";

/**
 * One provenance palette for every surface that draws the measured horizon.
 * The colours are intentionally close to each other: they separate measured
 * from inferred edges without turning the sky into a colour chart.
 */
export const HORIZON_SOURCE_COLORS: Record<HorizonAltitudeSource, string> = {
  measured: "#8ecae6",
  interpolated: "#6f9fc4",
  bounded: "#a99ac9",
  constant: "#6f9fc4",
  none: "#3d4b5c",
};
