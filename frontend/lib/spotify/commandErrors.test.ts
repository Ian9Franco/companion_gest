import { describe, expect, it } from "vitest";
import {
  interpretSpotifyPlayerCommandResponse,
  spotifyCommandNotice,
} from "./commandErrors";

describe("interpretSpotifyPlayerCommandResponse", () => {
  it("does not treat every 403 as premium", () => {
    const res = interpretSpotifyPlayerCommandResponse(
      403,
      "Player command failed: Restriction violated",
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.failure).toBe("restriction");
  });

  it("maps explicit premium errors", () => {
    const res = interpretSpotifyPlayerCommandResponse(403, "Premium required");
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.failure).toBe("premium");
  });

  it("maps missing device", () => {
    const res = interpretSpotifyPlayerCommandResponse(404, "No active device found");
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.failure).toBe("no_active_device");
    expect(spotifyCommandNotice(res.failure)).toMatch(/reproductor activo/i);
  });
});