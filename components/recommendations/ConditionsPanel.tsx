import type { ObservingReport } from "@/lib/recommendations";
import type { WeatherInput } from "@/lib/observingConditions";

export default function ConditionsPanel({
  conditions,
  weather,
  weatherLoading,
  weatherIsForecast = false,
  bortleClass,
}: {
  conditions: ObservingReport["conditions"];
  weather: WeatherInput | null;
  weatherLoading: boolean;
  /** True when `weather` is the hourly forecast for a previewed time. */
  weatherIsForecast?: boolean;
  bortleClass: number;
}) {
  const { sun, moon, weather: weatherAssessment } = conditions;

  return (
    <section className="rounded-xl border border-gray-300 bg-white/50 p-3 sm:p-4 dark:border-gray-700 dark:bg-gray-900/30">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
            Sky darkness
          </p>
          <p className="mt-1 text-sm font-semibold">{sun.label}</p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Sun {sun.altitude.toFixed(1)}° · Bortle {bortleClass}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
            Moon
          </p>
          <p className="mt-1 text-sm font-semibold">{moon.phase}</p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {(moon.illumination * 100).toFixed(0)}% illuminated ·{" "}
            {moon.altitude > 0
              ? `${moon.altitude.toFixed(1)}° altitude`
              : "below the horizon"}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
            Weather
          </p>
          {weatherAssessment.available && weather ? (
            <>
              <p className="mt-1 text-sm font-semibold">
                {weather.cloudCover.toFixed(0)}% cloud ·{" "}
                {weather.relativeHumidity.toFixed(0)}% humidity
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                {weather.windSpeedKmh.toFixed(0)} km/h wind
                {weather.visibilityKm !== undefined
                  ? ` · ${weather.visibilityKm.toFixed(0)} km visibility`
                  : ""}
              </p>
            </>
          ) : weatherLoading ? (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Checking the local forecast...
            </p>
          ) : (
            <p className="mt-1 rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1.5 text-xs leading-5 text-amber-800 dark:text-amber-200">
              Weather data is unavailable. Astronomical recommendations still
              run, but the score excludes clouds, humidity, and wind.
            </p>
          )}
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
            Model confidence
          </p>
          <p className="mt-1 text-sm font-semibold">
            {weatherLoading && !weather
              ? "Weather pending"
              : weatherAssessment.available
                ? `Weather factor ${Math.round(weatherAssessment.factor * 100)}/100`
                : "Weather excluded"}
          </p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {moon.altitude > 0
              ? "Moon interference is evaluated per target."
              : "Moon is below the horizon; no lunar penalty."}
          </p>
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-4 text-gray-500 dark:text-gray-400">
        {weatherIsForecast
          ? "Weather shown is the hourly Open-Meteo forecast for the previewed time, not a current measurement. "
          : "Weather is an Open-Meteo forecast-model estimate, not an on-site measurement. "}
        Atmospheric transparency is not directly measured; humidity and model
        visibility are used only as soft indicators. Scores are comparative
        suitability indices, not probabilities.
      </p>
    </section>
  );
}
