import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { sealPinterestSecret, unsealPinterestSecret } from "@/lib/pinterest/crypto";
import {
  mapPinterestBoardRow,
  mapPinterestPinRow,
  pickBestPinterestImage,
} from "@/lib/pinterest/client";

describe("pinterest crypto & mappers", () => {
  const prevKey = process.env.PINTEREST_TOKEN_ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.PINTEREST_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  });

  afterEach(() => {
    if (prevKey === undefined) delete process.env.PINTEREST_TOKEN_ENCRYPTION_KEY;
    else process.env.PINTEREST_TOKEN_ENCRYPTION_KEY = prevKey;
  });

  it("cifra y descifra tokens con AAD contextual", () => {
    const sealed = sealPinterestSecret("pin_access_secret_123", "conn:u1:f1");
    expect(sealed).not.toContain("pin_access_secret_123");
    expect(unsealPinterestSecret(sealed, "conn:u1:f1")).toBe("pin_access_secret_123");
    expect(() => unsealPinterestSecret(sealed, "conn:u2:f1")).toThrow();
  });

  it("mapea tableros con campos opcionales faltantes", () => {
    const board = mapPinterestBoardRow({
      id: "12345",
      name: "Inspiración Packaging",
      pin_count: 42,
      owner: { username: "estudio_ejemplo" },
      media: { pin_thumbnail_urls: ["https://i.pinimg.com/thumb.jpg"] },
    });
    expect(board).toEqual({
      pinterestBoardId: "12345",
      name: "Inspiración Packaging",
      description: undefined,
      coverImageUrl: "https://i.pinimg.com/thumb.jpg",
      boardUrl: "https://www.pinterest.com/estudio_ejemplo/",
      ownerUsername: "estudio_ejemplo",
      pinCount: 42,
    });
  });

  it("elige la mejor resolución disponible y mapea pines", () => {
    expect(
      pickBestPinterestImage({
        images: {
          "150x150": { url: "https://i.pinimg.com/150.jpg" },
          "600x": { url: "https://i.pinimg.com/600.jpg" },
        },
      }),
    ).toBe("https://i.pinimg.com/600.jpg");

    const pin = mapPinterestPinRow({
      id: "998877",
      board_id: "12345",
      title: "Paleta editorial",
      link: "https://example.com/ref",
      media: {
        media_type: "image",
        images: {
          "1200x": { url: "https://i.pinimg.com/1200.jpg" },
        },
      },
      created_at: "2026-12-01T12:00:00Z",
    });

    expect(pin).toEqual({
      pinterestPinId: "998877",
      pinterestBoardId: "12345",
      title: "Paleta editorial",
      description: undefined,
      imageUrl: "https://i.pinimg.com/1200.jpg",
      destinationUrl: "https://example.com/ref",
      pinterestUrl: "https://www.pinterest.com/pin/998877/",
      mediaType: "image",
      pinCreatedAt: "2026-12-01T12:00:00Z",
    });
  });
});
