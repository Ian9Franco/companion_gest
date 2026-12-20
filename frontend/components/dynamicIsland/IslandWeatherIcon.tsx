"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Moon,
  Snowflake,
  Sun,
} from "lucide-react";
import { useBuenosAiresWeather } from "@/lib/seasonal";

function isBuenosAiresNight(): boolean {
  try {
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Argentina/Buenos_Aires",
      hour: "numeric",
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr);
    return hour >= 20 || hour < 7;
  } catch {
    return false;
  }
}

/**
 * Ícono animado compacto del clima actual en Buenos Aires para la Dynamic Island.
 * - Solo muestra el ícono (tooltip con temperatura y condición al pasar el cursor).
 * - Reutiliza `useBuenosAiresWeather()` (caché server-side de 20 min, sin geolocalización).
 */
export function IslandWeatherIcon({ className = "" }: { className?: string }) {
  const weather = useBuenosAiresWeather();
  const reducedMotion = useReducedMotion();

  if (!weather.live || weather.weatherId == null) return null;

  const id = weather.weatherId;
  const night = isBuenosAiresNight();

  const label = [
    "Buenos Aires",
    weather.tempC != null ? `${weather.tempC}°C` : null,
    weather.condition,
  ]
    .filter(Boolean)
    .join(" · ");

  if (id >= 200 && id < 300) {
    return (
      <motion.span
        title={label}
        aria-label={label}
        className={`inline-flex shrink-0 items-center justify-center text-amber-400 ${className}`}
        animate={reducedMotion ? undefined : { opacity: [1, 0.55, 1], y: [0, -1, 0] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
      >
        <CloudLightning className="size-3.5" aria-hidden="true" />
      </motion.span>
    );
  }

  if (id >= 300 && id < 600) {
    return (
      <motion.span
        title={label}
        aria-label={label}
        className={`inline-flex shrink-0 items-center justify-center text-sky-400 ${className}`}
        animate={reducedMotion ? undefined : { y: [0, 1.5, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
      >
        <CloudRain className="size-3.5" aria-hidden="true" />
      </motion.span>
    );
  }

  if (id >= 600 && id < 700) {
    return (
      <motion.span
        title={label}
        aria-label={label}
        className={`inline-flex shrink-0 items-center justify-center text-sky-200 ${className}`}
        animate={reducedMotion ? undefined : { rotate: 360 }}
        transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
      >
        <Snowflake className="size-3.5" aria-hidden="true" />
      </motion.span>
    );
  }

  if (id >= 700 && id < 800) {
    return (
      <motion.span
        title={label}
        aria-label={label}
        className={`inline-flex shrink-0 items-center justify-center opacity-80 ${className}`}
        animate={reducedMotion ? undefined : { x: [-1, 1, -1] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      >
        <CloudFog className="size-3.5" aria-hidden="true" />
      </motion.span>
    );
  }

  if (id === 800) {
    if (night) {
      return (
        <motion.span
          title={label}
          aria-label={label}
          className={`inline-flex shrink-0 items-center justify-center text-amber-200 ${className}`}
          animate={reducedMotion ? undefined : { rotate: [-6, 6, -6] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
          <Moon className="size-3.5" aria-hidden="true" />
        </motion.span>
      );
    }
    return (
      <motion.span
        title={label}
        aria-label={label}
        className={`inline-flex shrink-0 items-center justify-center text-amber-400 ${className}`}
        animate={reducedMotion ? undefined : { rotate: 360 }}
        transition={{ duration: 22, repeat: Infinity, ease: "linear" }}
      >
        <Sun className="size-3.5" aria-hidden="true" />
      </motion.span>
    );
  }

  return (
    <motion.span
      title={label}
      aria-label={label}
      className={`inline-flex shrink-0 items-center justify-center opacity-85 ${className}`}
      animate={reducedMotion ? undefined : { x: [-1.5, 1.5, -1.5] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
    >
      <Cloud className="size-3.5" aria-hidden="true" />
    </motion.span>
  );
}
