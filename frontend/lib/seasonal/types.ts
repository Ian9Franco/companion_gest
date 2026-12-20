/**
 * Tipos compartidos del sistema de animaciones por temporada y clima.
 * Todo el módulo vive en `frontend/lib/seasonal/` para mantener
 * calendario, física de partículas y clima desacoplados y reutilizables.
 */

/** Estaciones astronómicas de Argentina (hemisferio sur). */
export type ArgentinaSeason = "summer" | "autumn" | "winter" | "spring";

/** Eventos especiales con fecha de inicio/fin inclusiva. */
export type SpecialSeasonEvent = "doomsday-christmas" | "new-year";

/** Cualquier animación de temporada seleccionable por el usuario o automática. */
export type SeasonId = SpecialSeasonEvent | ArgentinaSeason;

/** Semilla determinista para dibujar partículas sin usar Math.random() por frame. */
export interface ParticleSeed {
  /** Posición horizontal normalizada (0..1). */
  x: number;
  /** Posición vertical normalizada (0..1). */
  y: number;
  /** Tamaño base relativo (px aproximados). */
  radius: number;
  /** Velocidad base vertical (px/s). */
  speed: number;
  /** Desfase angular o de onda para evitar movimiento sincronizado. */
  phase: number;
  /** Variación de color o forma según índice. */
  variant: number;
}

/** Estado simplificado del clima en Buenos Aires (sin geolocalización del usuario). */
export interface BuenosAiresWeather {
  /** Indica si hay lluvia, llovizna o tormenta según códigos OpenWeather (2xx/3xx/5xx). */
  raining: boolean;
  /** Indica si el cielo está nublado/cubierto o con neblina (códigos 7xx / 801-804). */
  cloudy?: boolean;
  /** Cobertura visual: 0 despejado, 1 pocas, 2 dispersas, 3 rotas, 4 cubierto. */
  cloudCover?: 0 | 1 | 2 | 3 | 4;
  /** Niebla, bruma o humo (códigos OpenWeather 7xx). */
  fog?: boolean;
  /** Intensidad visual derivada del código OpenWeather (0 = seco, 1 = ligera, 2 = moderada, 3 = fuerte). */
  intensity: 0 | 1 | 2 | 3;
  /** Etiqueta legible opcional (ej. "Rain", "Drizzle", "Clear"). */
  condition: string | null;
  /** Temperatura actual en °C si está disponible. */
  tempC: number | null;
  /** Código numérico oficial de OpenWeather si estuvo disponible. */
  weatherId: number | null;
  /** true cuando la API key está configurada y el dato es real. */
  live: boolean;
}
