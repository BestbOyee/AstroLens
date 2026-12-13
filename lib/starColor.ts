/**
 * Star colours from a measured B−V colour index.
 *
 * B−V is converted to an effective temperature with the Ballesteros (2012)
 * approximation, then to a display RGB. The result is deliberately desaturated:
 * a real camera or eye sees most stars as white, and a saturated rainbow field
 * would misrepresent the sky. Stars without a colour index stay neutral.
 */

const NEUTRAL_STAR_COLOR = "#e6efff";
/** B−V outside this range is either missing data or a supergiant outlier. */
const MIN_COLOR_INDEX = -0.4;
const MAX_COLOR_INDEX = 2.2;
/** 0 = full blackbody saturation, 1 = white. */
const WHITE_MIX = 0.45;

export function colorIndexToTemperature(colorIndex: number): number {
  const bv = Math.max(MIN_COLOR_INDEX, Math.min(MAX_COLOR_INDEX, colorIndex));

  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Tanner Helland's blackbody approximation, in 0–255 channels. */
function temperatureToRgb(temperature: number): [number, number, number] {
  const t = Math.max(1000, Math.min(40000, temperature)) / 100;

  let red: number;
  if (t <= 66) {
    red = 255;
  } else {
    red = 329.698727446 * (t - 60) ** -0.1332047592;
  }

  let green: number;
  if (t <= 66) {
    green = 99.4708025861 * Math.log(t) - 161.1195681661;
  } else {
    green = 288.1221695283 * (t - 60) ** -0.0755148492;
  }

  let blue: number;
  if (t >= 66) {
    blue = 255;
  } else if (t <= 19) {
    blue = 0;
  } else {
    blue = 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  }

  return [clampChannel(red), clampChannel(green), clampChannel(blue)];
}

function toHex([red, green, blue]: [number, number, number]): string {
  return `#${[red, green, blue]
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * Display colour for a B−V index. Missing or non-finite values return the same
 * neutral as a star with no photometry, never a fabricated hue.
 */
export function starColorFromColorIndex(
  colorIndex: number | undefined | null,
): string {
  if (colorIndex === undefined || colorIndex === null) {
    return NEUTRAL_STAR_COLOR;
  }
  if (!Number.isFinite(colorIndex)) return NEUTRAL_STAR_COLOR;

  const [red, green, blue] = temperatureToRgb(
    colorIndexToTemperature(colorIndex),
  );
  const mix = (channel: number) =>
    clampChannel(channel + (255 - channel) * WHITE_MIX);

  return toHex([mix(red), mix(green), mix(blue)]);
}

export { NEUTRAL_STAR_COLOR };
