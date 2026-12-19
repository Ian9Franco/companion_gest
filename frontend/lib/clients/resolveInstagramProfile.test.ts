import { describe, expect, it } from "vitest";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";

describe("resolveInstagramProfileFromClient", () => {
  it("prefers Instagram social link", () => {
    const resolved = resolveInstagramProfileFromClient(
      { websiteUrl: "https://example.com" },
      {
        socialLinks: [
          {
            id: "1",
            platform: "Instagram",
            url: "https://www.instagram.com/ian.franco._/",
          },
        ],
      },
    );
    expect(resolved?.username).toBe("ian.franco._");
    expect(resolved?.source).toBe("social_link");
  });

  it("falls back to main website when it is Instagram", () => {
    const resolved = resolveInstagramProfileFromClient(
      { websiteUrl: "instagram.com/foo.bar" },
      { socialLinks: [] },
    );
    expect(resolved?.username).toBe("foo.bar");
    expect(resolved?.source).toBe("website");
  });
});