"use client";

import { useEffect, useState } from "react";
import type { BuenosAiresWeather } from "@/lib/seasonal/types";

const REFRESH_INTERVAL_MS = 20 * 60 * 1000;
const DEBUG_RAIN_KEY = "companion.debug.rainIntensity";
const DEBUG_RAIN_EVENT = "companion:debug-rain-change";

export type DebugRainLevel = null | "cloudy" | 0 | 1 | 2 | 3;

export function getDebugRainLevel(): DebugRainLevel {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(DEBUG_RAIN_KEY);
  if (raw === "cloudy") return "cloudy";
  if (raw === "0") return 0;
  if (raw === "1") return 1;
  if (raw === "2") return 2;
  if (raw === "3") return 3;
  return null;
}

export function setDebugRainLevel(level: DebugRainLevel): void {
  if (typeof window === "undefined") return;
  if (level === null) window.localStorage.removeItem(DEBUG_RAIN_KEY);
  else window.localStorage.setItem(DEBUG_RAIN_KEY, String(level));
  window.dispatchEvent(new Event(DEBUG_RAIN_EVENT));
}

const DRY_FALLBACK: BuenosAiresWeather = {
  raining: false,
  cloudy: false,
  cloudCover: 0,
  fog: false,
  intensity: 0,
  condition: null,
  tempC: null,
  weatherId: null,
  live: false,
};

/** Cobertura visual a partir del código OpenWeather. */
export function cloudCoverFromWeatherId(
  weatherId: number | null,
): 0 | 1 | 2 | 3 | 4 {
  if (weatherId == null) return 0;
  if (weatherId >= 200 && weatherId < 300) return 4;
  if (weatherId >= 300 && weatherId < 400) return 2;
  if (weatherId >= 500 && weatherId < 600) return weatherId >= 502 ? 4 : 3;
  if (weatherId >= 600 && weatherId < 700) return 3;
  if (weatherId >= 700 && weatherId < 800) return 3;
  if (weatherId === 801) return 1;
  if (weatherId === 802) return 2;
  if (weatherId === 803) return 3;
  if (weatherId === 804) return 4;
  return 0;
}

function isFogCode(weatherId: number | null): boolean {
  return weatherId != null && weatherId >= 700 && weatherId < 800;
}

/**
 * Consulta `/api/weather/buenos-aires` para activar la lluvia exclusiva
 * cuando llueve en Buenos Aires, SIN pedir ni leer la ubicación del usuario.
 *
 * El servidor cachea la respuesta de OpenWeather por 20 minutos para proteger
 * la cuota gratuita. Si no hay `OPENWEATHER_API_KEY`, devuelve `raining: false`.
 */
export function useBuenosAiresWeather(): BuenosAiresWeather {
  const [weather, setWeather] = useState<BuenosAiresWeather>(DRY_FALLBACK);
  const [debugLevel, setDebugLevel] = useState<DebugRainLevel>(() => getDebugRainLevel());

  useEffect(() => {
    const syncDebug = () => setDebugLevel(getDebugRainLevel());
    window.addEventListener(DEBUG_RAIN_EVENT, syncDebug);
    return () => window.removeEventListener(DEBUG_RAIN_EVENT, syncDebug);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetch("/api/weather/buenos-aires", {
          signal: controller.signal,
          cache: "default",
        });
        if (!res.ok) return;
        const data = (await res.json()) as Partial<BuenosAiresWeather> & { ok?: boolean };
        if (!active || !data.ok) return;
        const code = typeof data.weatherId === "number" ? data.weatherId : null;
        const cloudCover = cloudCoverFromWeatherId(code);
        setWeather({
          raining: Boolean(data.raining),
          cloudy: cloudCover > 0,
          cloudCover,
          fog: isFogCode(code),
          intensity: data.intensity ?? 0,
          condition: data.condition ?? null,
          tempC: typeof data.tempC === "number" ? data.tempC : null,
          weatherId: code,
          live: Boolean(data.live),
        });
      } catch {
        // Silencioso: si falla el clima, las animaciones de estación siguen andando igual.
      }
    }

    void load();
    const timer = window.setInterval(() => void load(), REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  if (debugLevel === "cloudy") {
    return {
      ...weather,
      raining: false,
      cloudy: true,
      cloudCover: 3,
      fog: false,
      intensity: 0,
      condition: "Clouds (preview)",
      weatherId: 803,
      live: true,
    };
  }

  if (debugLevel !== null) {
    const weatherId = debugLevel === 0 ? 800 : debugLevel === 1 ? 300 : debugLevel === 2 ? 500 : 200;
    const cloudCover = cloudCoverFromWeatherId(weatherId);
    return {
      ...weather,
      raining: debugLevel > 0,
      cloudy: cloudCover > 0,
      cloudCover,
      fog: false,
      intensity: debugLevel,
      condition:
        debugLevel === 0
          ? "Clear (preview)"
          : debugLevel === 1
            ? "Drizzle (preview)"
            : debugLevel === 2
              ? "Rain (preview)"
              : "Storm (preview)",
      weatherId,
      live: true,
    };
  }

  return weather;
}
