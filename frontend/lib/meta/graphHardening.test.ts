import { afterEach, describe, expect, it, vi } from "vitest";
import { createMetaGraphRuntime } from "@/lib/meta/credentials";
import { graphFetch, MetaApiError } from "./graph";

describe("graphFetch usage throttling", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("marks runtime rate-limited when usage headers exceed threshold", async () => {
    const runtime = createMetaGraphRuntime();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "x-app-usage": JSON.stringify({ call_count: 75 }),
        },
      }),
    );

    await expect(
      graphFetch("https://graph.facebook.com/v24.0/act_1/insights", {
        token: "tok",
        runtime,
      }),
    ).rejects.toBeInstanceOf(MetaApiError);

    expect(runtime.rateLimited).toBe(true);
    expect(runtime.peakUsagePct).toBeGreaterThanOrEqual(75);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0]!;
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: "Bearer tok",
    });
  });
});