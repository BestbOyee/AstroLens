/**
 * Angular altitude/azimuth grid for the 3D dome.
 *
 * The grid is a navigation aid, not new astronomy: both axes are the same
 * horizontal coordinates used by stars and catalog objects. Altitude circles
 * are drawn above the mathematical horizon, and azimuth meridians meet at the
 * zenith. The renderer converts these points to the EUS scene frame.
 */

export const SKY_GRID_STEP_DEGREES = 30;
export const SKY_GRID_SAMPLE_STEP_DEGREES = 2;

export interface SkyGridPoint {
  altitude: number;
  azimuth: number;
}

export interface SkyGridSegment {
  from: SkyGridPoint;
  to: SkyGridPoint;
}

/**
 * Builds short line segments so the dome needs no tessellation or curve
 * geometry. The default grid has altitude circles at 30° and 60° and
 * meridians every 30°.
 */
export function buildSkyGrid(
  stepDegrees: number = SKY_GRID_STEP_DEGREES,
): SkyGridSegment[] {
  if (
    !Number.isFinite(stepDegrees) ||
    stepDegrees <= 0 ||
    stepDegrees > 90 ||
    360 % stepDegrees !== 0
  ) {
    throw new Error("Grid step must divide 360° and be between 0° and 90°.");
  }

  const segments: SkyGridSegment[] = [];

  for (
    let altitude = stepDegrees;
    altitude < 90;
    altitude += stepDegrees
  ) {
    for (
      let azimuth = 0;
      azimuth < 360;
      azimuth += SKY_GRID_SAMPLE_STEP_DEGREES
    ) {
      segments.push({
        from: { altitude, azimuth },
        to: {
          altitude,
          azimuth: azimuth + SKY_GRID_SAMPLE_STEP_DEGREES,
        },
      });
    }
  }

  for (
    let azimuth = 0;
    azimuth < 360;
    azimuth += stepDegrees
  ) {
    for (
      let altitude = 0;
      altitude < 90;
      altitude += SKY_GRID_SAMPLE_STEP_DEGREES
    ) {
      segments.push({
        from: { altitude, azimuth },
        to: {
          altitude: altitude + SKY_GRID_SAMPLE_STEP_DEGREES,
          azimuth,
        },
      });
    }
  }

  return segments;
}
