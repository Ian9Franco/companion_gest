import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { optimizeImage } from "./optimizeImage";

describe("lib/media/optimizeImage", () => {
  it("resizes large PNG to WebP <= 1200px and reduces size", async () => {
    // 1800x1000 raw noisy-ish gradient PNG
    const width = 1800;
    const height = 1000;
    const raw = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 3;
        raw[i] = (x * 7 + y * 3) % 256;
        raw[i + 1] = (x * 5 + y * 11) % 256;
        raw[i + 2] = (x * 13 + y * 2) % 256;
      }
    }
    const bigPng = await sharp(raw, { raw: { width, height, channels: 3 } })
      .png({ compressionLevel: 1 })
      .toBuffer();

    const result = await optimizeImage(bigPng, "image/png");
    expect(result.contentType).toBe("image/webp");
    expect(result.ext).toBe("webp");
    expect(result.width).toBe(1200);
    expect(result.height).toBeLessThanOrEqual(1200);
    expect(result.bytesAfter).toBeLessThan(result.bytesBefore);
    expect(result.bytesBefore).toBe(bigPng.byteLength);
  });

  it("strips EXIF/metadata from JPEG output", async () => {
    const withExif = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 20, g: 120, b: 220 } },
    })
      .withMetadata({ exif: { IFD0: { Artist: "SecretAuthor", Software: "TestCam" } } })
      .jpeg({ quality: 95 })
      .toBuffer();

    const result = await optimizeImage(withExif, "image/jpeg");
    const outMeta = await sharp(result.buffer).metadata();
    expect(outMeta.exif).toBeUndefined();
    expect(result.contentType).toBe("image/webp");
  });

  it("preserves animation when converting animated GIF to WebP", async () => {
    // Build a 2-frame vertical stack raw image (200x400) -> animated GIF (2 pages of 200x200)
    const f1 = await sharp({
      create: { width: 200, height: 200, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } },
    })
      .raw()
      .toBuffer();
    const f2 = await sharp({
      create: { width: 200, height: 200, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 1 } },
    })
      .raw()
      .toBuffer();
    const animGif = await sharp(Buffer.concat([f1, f2]), {
      raw: { width: 200, height: 400, channels: 4, pageHeight: 200 },
    })
      .gif({ delay: [100, 100] })
      .toBuffer();

    const inMeta = await sharp(animGif, { animated: true }).metadata();
    expect(inMeta.pages).toBe(2);

    const result = await optimizeImage(animGif, "image/gif");
    const outMeta = await sharp(result.buffer, { animated: true }).metadata();
    expect(outMeta.pages).toBe(2);
    expect(result.contentType).toBe("image/webp");
  });

  it("rejects SVG inputs by mimeType or content sniffing", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>');
    await expect(optimizeImage(svg, "image/svg+xml")).rejects.toThrow(/SVG/i);
    await expect(optimizeImage(svg, "image/png")).rejects.toThrow(/SVG/i);
  });

  it("returns a controlled error for images exceeding pixel limit", async () => {
    // Construct a minimal PNG header claiming 10000x10000 = 100,000,000 pixels (> 40M limit)
    const hugePng = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .png()
      .toBuffer();
    // Overwrite width/height in IHDR (bytes 16..23)
    const tampered = Buffer.from(hugePng);
    tampered.writeUInt32BE(10000, 16);
    tampered.writeUInt32BE(10000, 20);

    await expect(optimizeImage(tampered, "image/png")).rejects.toThrow(
      /límite de píxeles|pixel limit/i,
    );
  });
});
