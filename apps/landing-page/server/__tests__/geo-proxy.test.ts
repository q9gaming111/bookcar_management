import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import autocompleteEndpoint from "../../api/geo/autocomplete";
import placeEndpoint from "../../api/geo/place";
import {
  DEFAULT_COUNTRY_CODE,
  GEOAPIFY_ATTRIBUTION,
  HCMC_BIAS_LAT,
  HCMC_BIAS_LNG,
  MAX_QUERY_LENGTH,
  handleGeoAutocompleteRequest,
  handleGeoPlaceRequest
} from "../geo-proxy";

const SECRET_KEY = "geoapify_super_secret_test_key_987654321";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(testDir, "../..");
const repoRoot = path.resolve(appDir, "../..");

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("Vercel API /api/geo/autocomplete proxy (AC-01, AC-02)", () => {
  it("rejects non-GET methods with 405, Allow: GET, and Cache-Control: no-store", async () => {
    const res = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=Ben%20Thanh", {
        method: "POST"
      }),
      { env: { GEOAPIFY_API_KEY: SECRET_KEY } }
    );

    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      error: "Method Not Allowed",
      code: "METHOD_NOT_ALLOWED"
    });
  });

  it("validates query length (3..120 chars after trim) and rejects invalid queries with 400", async () => {
    const invalidQueries = [
      "",
      "   ",
      "ab",
      "  ab  ",
      "a".repeat(MAX_QUERY_LENGTH + 1),
      `   ${"a".repeat(MAX_QUERY_LENGTH + 1)}   `
    ];
    const fetchMock = vi.fn();

    for (const q of invalidQueries) {
      const url = new URL("https://www.xeho247.com/api/geo/autocomplete");
      url.searchParams.set("q", q);
      const res = await handleGeoAutocompleteRequest(new Request(url), {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: fetchMock as unknown as typeof fetch
      });

      expect(res.status).toBe(400);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const body = (await res.json()) as { error: string; code: string };
      expect(body.code).toBe("INVALID_QUERY");
      expect(body.error).toBeTruthy();
    }

    const missingQueryRes = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: fetchMock as unknown as typeof fetch
      }
    );
    expect(missingQueryRes.status).toBe(400);
    expect(missingQueryRes.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts boundary query lengths (3 and 120 chars after trim), prioritizes VN / HCMC, and normalizes Geoapify JSON", async () => {
    const capturedUrls: URL[] = [];
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      capturedUrls.push(new URL(String(input)));
      return makeJsonResponse({
        results: [
          {
            place_id: "place-ben-thanh",
            address_line1: "Chợ Bến Thành",
            address_line2: "Phường Bến Thành, Quận 1, TP. Hồ Chí Minh, Việt Nam",
            formatted: "Chợ Bến Thành, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh, Việt Nam",
            lat: 10.7725,
            lon: 106.698
          },
          {
            place_id: "place-formatted-only",
            formatted: "Sân bay Tân Sơn Nhất, Tân Bình, TP. Hồ Chí Minh",
            lat: 10.8188,
            lon: 106.6519
          },
          {
            // Malformed item without valid coordinates should be filtered out
            place_id: "bad-item",
            formatted: "Invalid Place",
            lat: "not-a-number",
            lon: 106.7
          },
          {
            // Out-of-bounds coordinates should be filtered out
            place_id: "bad-range",
            formatted: "Out of bounds",
            lat: 99,
            lon: 106.7
          }
        ]
      });
    });

    // Lower boundary: 3 chars after trim
    const minRes = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=%20%20Q12%20%20&limit=6"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: fetchMock as unknown as typeof fetch
      }
    );

    expect(minRes.status).toBe(200);
    expect(minRes.headers.get("cache-control")).toBe("no-store");
    const minBody = await minRes.json();
    expect(minBody).toEqual({
      provider: "geoapify",
      attribution: GEOAPIFY_ATTRIBUTION,
      results: [
        {
          id: "place-ben-thanh",
          label: "Chợ Bến Thành",
          secondaryText: "Phường Bến Thành, Quận 1, TP. Hồ Chí Minh, Việt Nam",
          lat: 10.7725,
          lng: 106.698
        },
        {
          id: "place-formatted-only",
          label: "Sân bay Tân Sơn Nhất, Tân Bình, TP. Hồ Chí Minh",
          lat: 10.8188,
          lng: 106.6519
        }
      ]
    });

    expect(capturedUrls).toHaveLength(1);
    const upstream = capturedUrls[0];
    expect(upstream.origin + upstream.pathname).toBe(
      "https://api.geoapify.com/v1/geocode/autocomplete"
    );
    expect(upstream.searchParams.get("text")).toBe("Q12");
    expect(upstream.searchParams.get("filter")).toBe(`countrycode:${DEFAULT_COUNTRY_CODE}`);
    expect(upstream.searchParams.get("bias")).toBe(
      `proximity:${HCMC_BIAS_LNG},${HCMC_BIAS_LAT}`
    );
    expect(upstream.searchParams.get("lang")).toBe("vi");
    expect(upstream.searchParams.get("format")).toBe("json");
    expect(upstream.searchParams.get("limit")).toBe("6");
    expect(upstream.searchParams.get("apiKey")).toBe(SECRET_KEY);

    // Upper boundary: 120 chars with Vietnamese diacritics & special chars
    const maxQuery = `Số 123/45 Lê Lợi, Q.1 - ${"a".repeat(MAX_QUERY_LENGTH - 24)}`;
    expect(maxQuery.length).toBe(MAX_QUERY_LENGTH);
    const maxUrl = new URL("https://www.xeho247.com/api/geo/autocomplete");
    maxUrl.searchParams.set("q", `  ${maxQuery}  `);
    maxUrl.searchParams.set("limit", "99");

    const maxRes = await handleGeoAutocompleteRequest(new Request(maxUrl), {
      env: { GEO_PROVIDER: "  GeoApify  ", GEOAPIFY_API_KEY: SECRET_KEY },
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(maxRes.status).toBe(200);
    expect(capturedUrls[1].searchParams.get("text")).toBe(maxQuery);
    expect(capturedUrls[1].searchParams.get("limit")).toBe("10");
  });

  it("also normalizes GeoJSON FeatureCollection responses cleanly", async () => {
    const fetchMock = vi.fn(async () =>
      makeJsonResponse({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {
              place_id: "geojson-1",
              address_line1: "Landmark 81",
              address_line2: "Bình Thạnh, TP. Hồ Chí Minh"
            },
            geometry: {
              type: "Point",
              coordinates: [106.7218, 10.7949]
            }
          }
        ]
      })
    );

    const res = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=Landmark%2081"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: fetchMock as unknown as typeof fetch
      }
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      provider: "geoapify",
      attribution: GEOAPIFY_ATTRIBUTION,
      results: [
        {
          id: "geojson-1",
          label: "Landmark 81",
          secondaryText: "Bình Thạnh, TP. Hồ Chí Minh",
          lat: 10.7949,
          lng: 106.7218
        }
      ]
    });
  });

  it("returns 503 when GEOAPIFY_API_KEY is missing and ignores VITE_GEOAPIFY_API_KEY", async () => {
    const fetchMock = vi.fn();
    const onError = vi.fn();

    const res = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=Ben%20Thanh"),
      {
        env: { VITE_GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: fetchMock as unknown as typeof fetch,
        onError
      }
    );

    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const raw = await res.text();
    expect(raw).not.toContain(SECRET_KEY);
    expect(raw).not.toContain("stack");
    expect(JSON.parse(raw)).toEqual({
      error: "Dịch vụ gợi ý địa chỉ tạm thời chưa sẵn sàng.",
      code: "PROVIDER_NOT_CONFIGURED"
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 501 for unsupported GEO_PROVIDER without calling upstream", async () => {
    const fetchMock = vi.fn();
    const onError = vi.fn();

    const res = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=Ben%20Thanh"),
      {
        env: { GEO_PROVIDER: "goong", GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: fetchMock as unknown as typeof fetch,
        onError
      }
    );

    expect(res.status).toBe(501);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      error: "Nhà cung cấp bản đồ chưa được hỗ trợ.",
      code: "UNSUPPORTED_PROVIDER"
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps upstream 429, 4xx/5xx, invalid JSON, network error, and timeout to safe JSON without leaking API key or stack", async () => {
    const onError = vi.fn();

    // 1. Upstream 429 rate-limit
    const rateLimitedRes = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=Ben%20Thanh"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: vi.fn(async () =>
          makeJsonResponse(
            { message: `Quota exceeded for apiKey=${SECRET_KEY}` },
            429
          )
        ) as unknown as typeof fetch,
        onError
      }
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get("cache-control")).toBe("no-store");
    const rateLimitedText = await rateLimitedRes.text();
    expect(rateLimitedText).not.toContain(SECRET_KEY);
    expect(JSON.parse(rateLimitedText).code).toBe("RATE_LIMITED");

    // 2. Upstream 401/500 echoing secret key
    for (const upstreamStatus of [401, 403, 500, 503]) {
      const errRes = await handleGeoAutocompleteRequest(
        new Request("https://www.xeho247.com/api/geo/autocomplete?q=Ben%20Thanh"),
        {
          env: { GEOAPIFY_API_KEY: SECRET_KEY },
          fetchImpl: vi.fn(async () =>
            new Response(`Invalid apiKey ${SECRET_KEY} at stack trace`, {
              status: upstreamStatus
            })
          ) as unknown as typeof fetch,
          onError
        }
      );
      expect(errRes.status).toBe(502);
      expect(errRes.headers.get("cache-control")).toBe("no-store");
      const text = await errRes.text();
      expect(text).not.toContain(SECRET_KEY);
      expect(text).not.toContain("stack");
      expect(JSON.parse(text).code).toBe("UPSTREAM_ERROR");
    }

    // 3. Invalid JSON body from upstream
    const badJsonRes = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=Ben%20Thanh"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: vi.fn(async () => new Response("<html>502</html>", { status: 200 })) as unknown as typeof fetch,
        onError
      }
    );
    expect(badJsonRes.status).toBe(502);
    expect((await badJsonRes.json()).code).toBe("UPSTREAM_ERROR");

    // 4. Network error whose Error.message contains the secret URL
    const networkErrRes = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=Ben%20Thanh"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: vi.fn(async () => {
          throw new Error(`getaddrinfo ENOTFOUND https://api.geoapify.com?apiKey=${SECRET_KEY}`);
        }) as unknown as typeof fetch,
        onError
      }
    );
    expect(networkErrRes.status).toBe(502);
    expect(networkErrRes.headers.get("cache-control")).toBe("no-store");
    const netText = await networkErrRes.text();
    expect(netText).not.toContain(SECRET_KEY);
    expect(netText).not.toContain("ENOTFOUND");
    expect(JSON.parse(netText).code).toBe("UPSTREAM_ERROR");

    // 5. Upstream timeout
    let abortedSignal = false;
    const timeoutRes = await handleGeoAutocompleteRequest(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=Ben%20Thanh"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        timeoutMs: 25,
        fetchImpl: vi.fn((_url: string | URL | Request, init?: RequestInit) => {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              abortedSignal = true;
              const abortErr = new Error("Aborted");
              abortErr.name = "AbortError";
              reject(abortErr);
            });
          });
        }) as unknown as typeof fetch,
        onError
      }
    );
    expect(abortedSignal).toBe(true);
    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.headers.get("cache-control")).toBe("no-store");
    const timeoutText = await timeoutRes.text();
    expect(timeoutText).not.toContain(SECRET_KEY);
    expect(JSON.parse(timeoutText).code).toBe("UPSTREAM_TIMEOUT");

    // Verify no error log ever leaked the API key
    for (const call of onError.mock.calls) {
      expect(call.join(" ")).not.toContain(SECRET_KEY);
    }
  });
});

describe("Vercel API /api/geo/place contract (2-step provider readiness)", () => {
  it("rejects non-GET with 405 and invalid/missing id with 400", async () => {
    const methodRes = await handleGeoPlaceRequest(
      new Request("https://www.xeho247.com/api/geo/place?id=abc", {
        method: "POST"
      }),
      { env: { GEOAPIFY_API_KEY: SECRET_KEY } }
    );
    expect(methodRes.status).toBe(405);
    expect(methodRes.headers.get("allow")).toBe("GET");
    expect(methodRes.headers.get("cache-control")).toBe("no-store");

    const missingIdRes = await handleGeoPlaceRequest(
      new Request("https://www.xeho247.com/api/geo/place"),
      { env: { GEOAPIFY_API_KEY: SECRET_KEY } }
    );
    expect(missingIdRes.status).toBe(400);
    expect(missingIdRes.headers.get("cache-control")).toBe("no-store");
    expect((await missingIdRes.json()).code).toBe("INVALID_PLACE_ID");
  });

  it("resolves place details into normalized { provider, attribution, place } with Cache-Control: no-store", async () => {
    const capturedUrls: URL[] = [];
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      capturedUrls.push(new URL(String(input)));
      return makeJsonResponse({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {
              place_id: "51a1b2c3",
              address_line1: "Nhà thờ Đức Bà",
              address_line2: "01 Công xã Paris, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
              lat: 10.7798,
              lon: 106.699
            },
            geometry: {
              type: "Point",
              coordinates: [106.699, 10.7798]
            }
          }
        ]
      });
    });

    const res = await handleGeoPlaceRequest(
      new Request("https://www.xeho247.com/api/geo/place?id=51a1b2c3"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: fetchMock as unknown as typeof fetch
      }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      provider: "geoapify",
      attribution: GEOAPIFY_ATTRIBUTION,
      place: {
        id: "51a1b2c3",
        label: "Nhà thờ Đức Bà",
        secondaryText: "01 Công xã Paris, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
        lat: 10.7798,
        lng: 106.699
      }
    });
    expect(capturedUrls[0].origin + capturedUrls[0].pathname).toBe(
      "https://api.geoapify.com/v2/place-details"
    );
    expect(capturedUrls[0].searchParams.get("id")).toBe("51a1b2c3");
    expect(capturedUrls[0].searchParams.get("apiKey")).toBe(SECRET_KEY);
  });

  it("returns 404 when place is not found and safe errors when misconfigured", async () => {
    const notFoundRes = await handleGeoPlaceRequest(
      new Request("https://www.xeho247.com/api/geo/place?id=missing-place"),
      {
        env: { GEOAPIFY_API_KEY: SECRET_KEY },
        fetchImpl: vi.fn(async () =>
          makeJsonResponse({ type: "FeatureCollection", features: [] })
        ) as unknown as typeof fetch
      }
    );
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get("cache-control")).toBe("no-store");
    expect((await notFoundRes.json()).code).toBe("PLACE_NOT_FOUND");

    const noKeyRes = await handleGeoPlaceRequest(
      new Request("https://www.xeho247.com/api/geo/place?id=51a1b2c3"),
      { env: {}, onError: vi.fn() }
    );
    expect(noKeyRes.status).toBe(503);
    expect(noKeyRes.headers.get("cache-control")).toBe("no-store");
  });

  it("exposes Vercel Web Fetch handler default exports on api/geo/autocomplete.ts and api/geo/place.ts", async () => {
    const autoRes = await autocompleteEndpoint.fetch(
      new Request("https://www.xeho247.com/api/geo/autocomplete?q=ab")
    );
    expect(autoRes.status).toBe(400);
    expect(autoRes.headers.get("cache-control")).toBe("no-store");

    const placeRes = await placeEndpoint.fetch(
      new Request("https://www.xeho247.com/api/geo/place")
    );
    expect(placeRes.status).toBe(400);
    expect(placeRes.headers.get("cache-control")).toBe("no-store");
  });
});

describe("Landing-page security & configuration invariants (AC-02, AC-03)", () => {
  it("preserves envPrefix: [] in vite.config.ts and never exposes geo secrets to client bundle", () => {
    const viteConfig = fs.readFileSync(path.join(appDir, "vite.config.ts"), "utf8");
    expect(viteConfig).toContain("envPrefix: []");
    expect(viteConfig).not.toContain("GEOAPIFY_API_KEY");
    expect(viteConfig).not.toContain("VITE_GEO");
  });

  it("documents server-only GEO_PROVIDER and GEOAPIFY_API_KEY in .env.example without VITE_ prefix", () => {
    const rootEnv = fs.readFileSync(path.join(repoRoot, ".env.example"), "utf8");
    const appEnv = fs.readFileSync(path.join(appDir, ".env.example"), "utf8");

    for (const content of [rootEnv, appEnv]) {
      expect(content).toContain("GEO_PROVIDER=geoapify");
      expect(content).toContain("GEOAPIFY_API_KEY=");
      expect(content).not.toContain("VITE_GEO_PROVIDER");
      expect(content).not.toContain("VITE_GEOAPIFY_API_KEY");
    }
  });

  it("preserves all security headers in vercel.json and enforces Cache-Control: no-store on /api/*", () => {
    const vercelConfig = JSON.parse(
      fs.readFileSync(path.join(appDir, "vercel.json"), "utf8")
    ) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };

    const globalRule = vercelConfig.headers.find((rule) => rule.source === "/(.*)");
    expect(globalRule).toBeDefined();
    expect(globalRule?.headers).toEqual(
      expect.arrayContaining([
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Content-Security-Policy",
          value: "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"
        }
      ])
    );

    const apiRule = vercelConfig.headers.find((rule) => rule.source === "/api/(.*)");
    expect(apiRule).toBeDefined();
    expect(apiRule?.headers).toContainEqual({
      key: "Cache-Control",
      value: "no-store"
    });
  });
});
