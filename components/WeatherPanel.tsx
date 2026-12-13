"use client";

import type { CurrentWeather } from "@/hooks/useCurrentWeather";
import { useObservatory } from "@/context/ObservatoryContext";
import { formatTemperature, formatWindSpeed } from "@/lib/units";

interface WeatherPanelProps {
  weather: CurrentWeather | null;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

function describeWeatherCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code === 85 || code === 86) return "Snow showers";
  if (code >= 95 && code <= 99) return "Thunderstorms";
  return "Conditions unavailable";
}

export default function WeatherPanel({
  weather,
  loading,
  error,
  lastUpdated,
}: WeatherPanelProps) {
  const { preferences } = useObservatory();

  return (
    <section className="space-y-3 rounded-xl border border-observatory-line p-4">
      <div>
        <h2 className="text-lg font-semibold">
          Current weather
        </h2>
        <p className="text-sm text-observatory-muted">
          Live conditions for your selected observing coordinates
        </p>
      </div>

      {loading && (
        <p role="status" className="text-sm">
          Fetching current weather...
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">
          Weather is unavailable: {error}
          {" "}Astronomy recommendations can still be calculated.
        </p>
      )}

      {!loading && !error && weather && (
        <>
          <p className="text-lg font-medium">
            {describeWeatherCode(weather.weatherCode)}
          </p>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-sm text-observatory-muted">Temperature</p>
              <p className="text-lg font-semibold">
                {formatTemperature(
                  weather.temperatureC,
                  preferences.units.temperature,
                )}
              </p>
            </div>

            <div>
              <p className="text-sm text-observatory-muted">Cloud cover</p>
              <p className="text-lg font-semibold">
                {weather.cloudCover}%
              </p>
            </div>

            <div>
              <p className="text-sm text-observatory-muted">Humidity</p>
              <p className="text-lg font-semibold">
                {weather.relativeHumidity}%
              </p>
            </div>

            <div>
              <p className="text-sm text-observatory-muted">Wind</p>
              <p className="text-lg font-semibold">
                {formatWindSpeed(
                  weather.windSpeedKmh,
                  preferences.units.windSpeed,
                )}
              </p>
            </div>
          </div>

          <p className="text-xs text-observatory-muted">
            Provider time: {weather.time.replace("T", " ")}
          </p>

          {lastUpdated && (
            <p className="text-xs text-observatory-muted">
              Retrieved: {lastUpdated.toLocaleTimeString()}
            </p>
          )}

          <p className="text-xs text-observatory-muted">
            Cloud cover is a forecast-model estimate and may not match
            conditions at your exact viewing spot.
          </p>
        </>
      )}
    </section>
  );
}
