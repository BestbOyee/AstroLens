
"use client";

import { useEffect, useRef, useState } from "react";

import { roundForWeather } from "@/lib/geoPrivacy";

export interface CurrentWeather {
  time: string;
  temperatureC: number;
  relativeHumidity: number;
  cloudCover: number;
  windSpeedKmh: number;
  weatherCode: number;
  /** Open-Meteo model visibility in kilometres, when available. */
  visibilityKm?: number;
}

interface OpenMeteoResponse {
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    cloud_cover?: number;
    wind_speed_10m?: number;
    weather_code?: number;
    visibility?: number;
  };
}

interface WeatherState {
  weather: CurrentWeather | null;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

export function useCurrentWeather(
  latitude: number,
  longitude: number
): WeatherState {
  const [weather, setWeather] = useState<CurrentWeather | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;

    async function loadWeather(clearPrevious: boolean) {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;
      const requestId = ++requestIdRef.current;

      // A new location invalidates the previous location's weather before the
      // replacement request starts. A scheduled refresh keeps the last good
      // reading visible until it succeeds.
      if (clearPrevious) {
        setWeather(null);
        setLastUpdated(null);
      }
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          // Rounded before the request: the weather grid does not need more
          // than about 1 km, and the exact site stays in this browser.
          latitude: String(roundForWeather(latitude)),
          longitude: String(roundForWeather(longitude)),
          current:
            "temperature_2m,relative_humidity_2m,cloud_cover,wind_speed_10m,weather_code,visibility",
          timezone: "auto",
        });

        const response = await fetch(
          `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
          { signal: requestController.signal }
        );

        if (!response.ok) {
          throw new Error(`Weather service returned ${response.status}.`);
        }

        const data: OpenMeteoResponse = await response.json();
        const current = data.current;

        if (
          !current ||
          typeof current.time !== "string" ||
          typeof current.temperature_2m !== "number" ||
          typeof current.relative_humidity_2m !== "number" ||
          typeof current.cloud_cover !== "number" ||
          typeof current.wind_speed_10m !== "number" ||
          typeof current.weather_code !== "number"
        ) {
          throw new Error("The weather service returned incomplete data.");
        }

        if (!cancelled && requestId === requestIdRef.current) {
          setWeather({
            time: current.time,
            temperatureC: current.temperature_2m,
            relativeHumidity: current.relative_humidity_2m,
            cloudCover: current.cloud_cover,
            windSpeedKmh: current.wind_speed_10m,
            weatherCode: current.weather_code,
            visibilityKm:
              typeof current.visibility === "number" &&
              Number.isFinite(current.visibility)
                ? current.visibility / 1000
                : undefined,
          });
          setLastUpdated(new Date());
        }
      } catch (err) {
        if (
          cancelled ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }

        if (requestId === requestIdRef.current) {
          setWeather(null);
          setLastUpdated(null);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to retrieve current weather."
          );
        }
      } finally {
        if (!cancelled && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }

    void loadWeather(true);

    const interval = window.setInterval(() => {
      void loadWeather(false);
    }, 10 * 60 * 1000);

    return () => {
      cancelled = true;
      requestIdRef.current += 1;
      controller?.abort();
      window.clearInterval(interval);
    };
  }, [latitude, longitude]);

  return { weather, loading, error, lastUpdated };
}
