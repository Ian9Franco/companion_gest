export type SpotifyCommandFailure = "premium" | "no_active_device" | "restriction" | "unknown";

export type SpotifyCommandResult =
  | { ok: true }
  | { ok: false; failure: SpotifyCommandFailure; apiMessage?: string };

/** Map Spotify Web API player command HTTP errors to user-facing causes. */
export function interpretSpotifyPlayerCommandResponse(
  status: number,
  apiMessage = "",
): SpotifyCommandResult {
  const msg = apiMessage.trim();
  const lower = msg.toLowerCase();

  if (
    status === 404 ||
    lower.includes("no active device") ||
    lower.includes("device not found")
  ) {
    return { ok: false, failure: "no_active_device", apiMessage: msg || undefined };
  }

  if (
    status === 403 &&
    (lower.includes("premium") ||
      lower.includes("subscription") ||
      lower.includes("not a premium"))
  ) {
    return { ok: false, failure: "premium", apiMessage: msg || undefined };
  }

  if (status === 403) {
    return { ok: false, failure: "restriction", apiMessage: msg || undefined };
  }

  if (!status || status >= 200 && status < 300) {
    return { ok: true };
  }

  return { ok: false, failure: "unknown", apiMessage: msg || undefined };
}

export function spotifyCommandNotice(failure: SpotifyCommandFailure): string {
  switch (failure) {
    case "premium":
      return "Control remoto requiere Spotify Premium.";
    case "no_active_device":
      return "No hay un reproductor activo. Abrí Spotify en el móvil o escritorio y empezá a reproducir.";
    case "restriction":
      return "Spotify bloqueó este control. Con Premium, probá otro dispositivo o reabrí la app de Spotify.";
    default:
      return "No se pudo enviar el comando. Reintentá en unos segundos.";
  }
}