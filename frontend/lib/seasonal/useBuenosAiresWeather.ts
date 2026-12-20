"use client";

import { useEffect, useState } from "react";
import type { BuenosAiresWeather } from "@/lib/seasonal/types";

const REFRESH_INTERVAL_MS = 20 * 60 * 1000;

const DRY_FALLBACK: BuenosAiresWeather = {
  raining: false,
  intensity: 0,
  condition: null,
  tempC: null,
  weatherId: null,
  live: false,
};

/**
 * Consulta `/api/weather/buenos-aires` para activar la lluvia exclusiva
 * cuando llueve en Buenos Aires, SIN pedir ni leer la ubicación del usuario.
 *
 * El servidor cachea la respuesta de OpenWeather por 20 minutos para proteger
 * la cuota gratuita. Si no hay `OPENWEATHER_API_KEY`, devuelve `raining: false`.
 */
export function useBuenosAiresWeather(): BuenosAiresWeather {
  const [weather, setWeather] = useState<BuenosAiresWeather>(DRY_FALLBACK);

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
        setWeather({
          raining: Boolean(data.raining),
          intensity: data.intensity ?? 0,
          condition: data.condition ?? null,
          tempC: typeof data.tempC === "number" ? data.tempC : null,
          weatherId: typeof data.weatherId === "number" ? data.weatherId : null,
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

  return weather;
}
