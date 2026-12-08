/**
 * Relative time preview for the 3D sky.
 *
 * The slider is a what-if view, not a saved observation time. Keep the range
 * small enough to compare nearby hours without implying an ephemeris table or
 * changing the observer's stored settings.
 */

export const SKY_TIME_SHIFT_LIMIT_MINUTES = 12 * 60;
export const SKY_TIME_SHIFT_STEP_MINUTES = 15;

export function clampSkyTimeShift(minutes: number): number {
  if (!Number.isFinite(minutes)) return 0;

  return Math.max(
    -SKY_TIME_SHIFT_LIMIT_MINUTES,
    Math.min(SKY_TIME_SHIFT_LIMIT_MINUTES, Math.round(minutes)),
  );
}

export function shiftSkyTime(date: Date, minutes: number): Date {
  return new Date(
    date.getTime() + clampSkyTimeShift(minutes) * 60_000,
  );
}

export function formatSkyTimeShift(minutes: number): string {
  const shift = clampSkyTimeShift(minutes);

  if (shift === 0) return "Now";

  const absolute = Math.abs(shift);
  const hours = Math.floor(absolute / 60);
  const remainder = absolute % 60;
  const parts: string[] = [];

  if (hours > 0) parts.push(`${hours}h`);
  if (remainder > 0) parts.push(`${remainder}m`);

  return `${shift > 0 ? "+" : "-"}${parts.join(" ")}`;
}
