/**
 * Fase 4A — Árbitro opcional con Gemini Flash Vision solo para empates o zona gris de `dHash`.
 * Fail-safe: sin API key, ante timeout o respuesta inválida devuelve `null` (queda en `suggested`).
 */

const GEMINI_VISION_MODEL = "gemini-2.5-flash";
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;

export interface VisionTiebreakCandidate {
  id: string;
  imageUrl: string;
}

export interface VisionTiebreakResult {
  matchedId: string | null;
  confidence: number;
  reason: string;
}

async function fetchImageInlinePart(
  url: string,
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  if (!/^https:\/\//i.test(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) return null;
    return {
      inlineData: {
        mimeType: contentType.split(";")[0]!.trim(),
        data: Buffer.from(buf).toString("base64"),
      },
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonResponse(rawText: string): VisionTiebreakResult | null {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned) as {
      matchedId?: unknown;
      confidence?: unknown;
      reason?: unknown;
    };
    const confidence = Number(parsed.confidence);
    if (!Number.isFinite(confidence)) return null;
    return {
      matchedId:
        typeof parsed.matchedId === "string" && parsed.matchedId.trim()
          ? parsed.matchedId.trim()
          : null,
      confidence: Math.max(0, Math.min(100, Math.round(confidence))),
      reason: typeof parsed.reason === "string" ? parsed.reason.slice(0, 240) : "",
    };
  } catch {
    return null;
  }
}

/**
 * Compara la imagen de referencia contra 1..4 candidatos ambiguos del MISMO cliente.
 * Pensado para distinguir flyers con la misma plantilla/colores leyendo texto y producto.
 */
export async function resolveVisualTiebreakWithGemini(params: {
  referenceImageUrl: string;
  candidates: VisionTiebreakCandidate[];
  apiKey?: string;
}): Promise<VisionTiebreakResult | null> {
  const apiKey = (params.apiKey ?? process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey || !params.candidates.length) return null;

  const refPart = await fetchImageInlinePart(params.referenceImageUrl);
  if (!refPart) return null;

  const loaded: Array<{ id: string; part: { inlineData: { mimeType: string; data: string } } }> = [];
  for (const c of params.candidates.slice(0, 4)) {
    const part = await fetchImageInlinePart(c.imageUrl);
    if (part) loaded.push({ id: c.id, part });
  }
  if (!loaded.length) return null;

  const idsList = loaded.map((c, idx) => `Imagen ${idx + 2}: id="${c.id}"`).join("\n");
  const prompt = [
    "Sos un verificador de publicaciones. La Imagen 1 es el flyer/diseño de referencia aprobado.",
    "Las siguientes imágenes son capturas reales de Instagram Stories del mismo cliente:",
    idsList,
    "Decidí cuál captura corresponde exactamente al mismo diseño/flyer base (ignorando compresión, stickers de Instagram, menciones o barras de hora).",
    "Si varias comparten plantilla pero cambia el texto/producto, fijate en el texto impreso y el producto principal.",
    "Respondé SOLO JSON válido: {\"matchedId\": \"<id o null>\", \"confidence\": 0..100, \"reason\": \"breve\"}.",
  ].join("\n");

  const parts = [
    { text: prompt },
    refPart,
    ...loaded.map((c) => c.part),
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_VISION_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    if (!text) return null;
    const parsed = parseJsonResponse(text);
    if (!parsed) return null;
    if (parsed.matchedId && !loaded.some((c) => c.id === parsed.matchedId)) {
      return { matchedId: null, confidence: 0, reason: "id_fuera_de_lista" };
    }
    return parsed;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
