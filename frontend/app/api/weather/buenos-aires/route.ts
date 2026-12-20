import { NextResponse } from "next/server";

/**
 * Coordenadas fijas de Buenos Aires, Argentina.
 * Nunca se solicita ni se lee la ubicación del dispositivo del usuario.
 */
const BUENOS_AIRES_LAT = -34.6037;
const BUENOS_AIRES_LON = -58.3816;
const CACHE_SECONDS = 1200; // 20 minutos

/**
 * Clasifica la intensidad de lluvia a partir del código oficial de OpenWeather:
 * - 2xx: Tormenta (fuerte)
 * - 3xx: Llovizna (ligera)
 * - 500–501: Lluvia ligera/moderada
 * - 502–531: Lluvia intensa / chaparrones
 */
function classifyRainIntensity(weatherId: number | null): 0 | 1 | 2 | 3 {
  if (weatherId == null) return 0;
  if (weatherId >= 200 && weatherId < 300) return 3;
  if (weatherId >= 300 && weatherId < 400) return 1;
  if (weatherId === 500 || weatherId === 520) return 1;
  if (weatherId === 501 || weatherId === 521) return 2;
  if (weatherId >= 502 && weatherId < 600) return 3;
  return 0;
}

/**
 * Proxy server-side cacheado hacia OpenWeatherMap para saber si llueve en Buenos Aires.
 * Requiere `OPENWEATHER_API_KEY` en el servidor (Vercel / `.env.local`).
 */
export async function GET() {
  const apiKey = process.env.OPENWEATHER_API_KEY?.trim() || "";
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: true,
        live: false,
        raining: false,
        intensity: 0,
        condition: null,
        tempC: null,
        weatherId: null,
      },
      {
        headers: {
          "Cache-Control": `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=600`,
        },
      },
    );
  }

  try {
    const url = new URL("https://api.openweathermap.org/data/2.5/weather");
    url.searchParams.set("lat", String(BUENOS_AIRES_LAT));
    url.searchParams.set("lon", String(BUENOS_AIRES_LON));
    url.searchParams.set("appid", apiKey);
    url.searchParams.set("units", "metric");
    url.searchParams.set("lang", "es");

    const res = await fetch(url, {
      next: { revalidate: CACHE_SECONDS },
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          live: false,
          raining: false,
          intensity: 0,
          condition: null,
          tempC: null,
          weatherId: null,
        },
        { status: 502 },
      );
    }

    const data = (await res.json()) as {
      weather?: { id?: number; main?: string; description?: string }[];
      main?: { temp?: number };
    };
    const primary = data.weather?.[0];
    const weatherId = typeof primary?.id === "number" ? primary.id : null;
    const intensity = classifyRainIntensity(weatherId);

    return NextResponse.json(
      {
        ok: true,
        live: true,
        raining: intensity > 0,
        intensity,
        condition: primary?.main ?? null,
        tempC: typeof data.main?.temp === "number" ? Math.round(data.main.temp) : null,
        weatherId,
      },
      {
        headers: {
          "Cache-Control": `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=600`,
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        live: false,
        raining: false,
        intensity: 0,
        condition: null,
        tempC: null,
        weatherId: null,
      },
      { status: 502 },
    );
  }
}
