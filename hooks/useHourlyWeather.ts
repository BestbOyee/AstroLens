"use client";

import { useEffect, useRef, useState } from "react";

import { roundForWeather } from "@/lib/geoPrivacy";
import {
  parseHourlyWeather,
  type HourlyWeatherSample,
  type OpenMeteoHourlyResponse,
} from "@/lib/hourlyWeather";

interface HourlyWeatherState {
  samples: HourlyWeatherSample[];
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

/**
 * Two days of hourly Open-Meteo forecast values for the planning sweep.
 *
 * These are forecast-model estimates, not measurements. The hook keeps the last
 * good samples visible during a scheduled refresh and clears them when the
 * location changes.
 */
export function useHourlyWeather(
  latitude: number,
  longitude: number,
): HourlyWeatherState {
  const [samples, setSamples] = useState<HourlyWeatherSample[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;

    async function loadForecast(clearPrevious: boolean) {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;
      const requestId = ++requestIdRef.current;

      if (clearPrevious) {
        setSamples([]);
        setLastUpdated(null);
      }
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          latitude: String(roundForWeather(latitude)),
          longitude: String(roundForWeather(longitude)),
          hourly:
            "temperature_2m,relative_humidity_2m,cloud_cover,wind_speed_10m,visibility",
          forecast_days: "2",
          timezone: "UTC",
        });

        const response = await fetch(
          `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
          { signal: requestController.signal },
        );

        if (!response.ok) {
          throw new Error(`Forecast service returned ${response.status}.`);
        }

        const data: OpenMeteoHourlyResponse = await response.json();
        const parsed = parseHourlyWeather(data);

        if (parsed.length === 0) {
          throw new Error("The forecast service returned no hourly values.");
        }

        if (!cancelled && requestId === requestIdRef.current) {
          setSamples(parsed);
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
          setSamples([]);
          setLastUpdated(null);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to retrieve the hourly forecast.",
          );
        }
      } finally {
        if (!cancelled && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }

    void loadForecast(true);

    const interval = window.setInterval(() => {
      void loadForecast(false);
    }, 30 * 60 * 1000);

    return () => {
      cancelled = true;
      requestIdRef.current += 1;
      controller?.abort();
      window.clearInterval(interval);
    };
  }, [latitude, longitude]);

  return { samples, loading, error, lastUpdated };
}
