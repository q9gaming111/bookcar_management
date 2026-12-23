import { describe, expect, it, vi } from "vitest";
import {
  EARTH_RADIUS_KM,
  INTERCITY_ROAD_FACTOR,
  MAX_SEARCH_QUERY_LENGTH,
  URBAN_DISTANCE_THRESHOLD_KM,
  URBAN_ROAD_FACTOR,
  calculateHaversineKm,
  estimateDistanceKm,
  resolvePlace,
  searchPlaces,
  type GeoCoordinates
} from "../services/geoService";

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function pointNorthByKm(origin: GeoCoordinates, km: number): GeoCoordinates {
  const deltaLatDeg = (km / EARTH_RADIUS_KM) * (180 / Math.PI);
  return { lat: origin.lat + deltaLatDeg, lng: origin.lng };
}

describe("geoService — Haversine & estimateDistanceKm (AC-04, AC-06)", () => {
  it("returns 0 when pickup and destination have identical coordinates", () => {
    const point = { lat: 10.7769, lng: 106.7009 };
    expect(calculateHaversineKm(point, point)).toBe(0);
    expect(estimateDistanceKm(point, point)).toBe(0);
  });

  it("applies 1.3x urban road factor for Haversine distances <= 25 km", () => {
    // Chợ Bến Thành -> Sân bay Tân Sơn Nhất (~7.2 km straight-line)
    const benThanh = { lat: 10.7725, lng: 106.698 };
    const tanSonNhat = { lat: 10.8188, lng: 106.6519 };

    const raw = calculateHaversineKm(benThanh, tanSonNhat);
    expect(raw).not.toBeNull();
    expect(raw!).toBeGreaterThan(6.5);
    expect(raw!).toBeLessThan(8.0);

    const estimated = estimateDistanceKm(benThanh, tanSonNhat);
    expect(estimated).toBeCloseTo(raw! * URBAN_ROAD_FACTOR, 10);
  });

  it("applies exact threshold at 25 km (<= 25 uses 1.3x, > 25 uses 1.2x)", () => {
    const origin = { lat: 10.7769, lng: 106.7009 };

    // Just below / at 25 km
    const atThresholdTarget = pointNorthByKm(origin, URBAN_DISTANCE_THRESHOLD_KM - 1e-6);
    const rawAt = calculateHaversineKm(origin, atThresholdTarget)!;
    expect(rawAt).toBeLessThanOrEqual(URBAN_DISTANCE_THRESHOLD_KM);
    expect(estimateDistanceKm(origin, atThresholdTarget)).toBeCloseTo(
      rawAt * URBAN_ROAD_FACTOR,
      10
    );

    // Just above 25 km
    const aboveThresholdTarget = pointNorthByKm(origin, URBAN_DISTANCE_THRESHOLD_KM + 0.01);
    const rawAbove = calculateHaversineKm(origin, aboveThresholdTarget)!;
    expect(rawAbove).toBeGreaterThan(URBAN_DISTANCE_THRESHOLD_KM);
    expect(estimateDistanceKm(origin, aboveThresholdTarget)).toBeCloseTo(
      rawAbove * INTERCITY_ROAD_FACTOR,
      10
    );
  });

  it("applies 1.2x intercity road factor for Haversine distances > 25 km", () => {
    // TP.HCM -> Vũng Tàu (~63.7 km straight-line)
    const hcmc = { lat: 10.7769, lng: 106.7009 };
    const vungTau = { lat: 10.346, lng: 107.0843 };

    const raw = calculateHaversineKm(hcmc, vungTau);
    expect(raw).not.toBeNull();
    expect(raw!).toBeGreaterThan(60);
    expect(raw!).toBeLessThan(70);

    const estimated = estimateDistanceKm(hcmc, vungTau);
    expect(estimated).toBeCloseTo(raw! * INTERCITY_ROAD_FACTOR, 10);
  });

  it("returns null for invalid or out-of-range coordinates", () => {
    const valid = { lat: 10.7769, lng: 106.7009 };
    const invalidCases: unknown[] = [
      { lat: Number.NaN, lng: 106.7 },
      { lat: 10.7, lng: Number.POSITIVE_INFINITY },
      { lat: 90.1, lng: 106.7 },
      { lat: -91, lng: 106.7 },
      { lat: 10.7, lng: 181 },
      { lat: 10.7, lng: -180.5 },
      null,
      undefined
    ];

    for (const invalid of invalidCases) {
      expect(estimateDistanceKm(invalid as GeoCoordinates, valid)).toBeNull();
      expect(estimateDistanceKm(valid, invalid as GeoCoordinates)).toBeNull();
    }
  });
});

describe("geoService — resolvePlace passthrough & 2-step lookup (AC-04, AC-06)", () => {
  it("returns immediately with 0 fetch calls when suggestion already has valid lat/lng", async () => {
    const fetchMock = vi.fn();

    const resolved = await resolvePlace(
      {
        id: "place-ben-thanh",
        label: "Chợ Bến Thành",
        secondaryText: "Quận 1, TP. Hồ Chí Minh",
        lat: 10.7725,
        lng: 106.698
      },
      { fetchImpl: fetchMock as unknown as typeof fetch }
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(resolved).toEqual({
      id: "place-ben-thanh",
      label: "Chợ Bến Thành",
      secondaryText: "Quận 1, TP. Hồ Chí Minh",
      lat: 10.7725,
      lng: 106.698
    });

    // Coordinate (0, 0) is also valid and must passthrough without fetch
    const zeroResolved = await resolvePlace(
      { id: "zero-point", label: "Null Island", lat: 0, lng: 0 },
      { fetchImpl: fetchMock as unknown as typeof fetch }
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(zeroResolved).toEqual({
      id: "zero-point",
      label: "Null Island",
      lat: 0,
      lng: 0
    });
  });

  it("calls /api/geo/place when coordinates are missing (2-step provider support)", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      expect(url).toBe("/api/geo/place?id=goong-place-42");
      return makeJsonResponse({
        provider: "goong",
        attribution: "Goong Maps",
        place: {
          id: "goong-place-42",
          label: "Landmark 81",
          secondaryText: "Bình Thạnh, TP. Hồ Chí Minh",
          lat: 10.7949,
          lng: 106.7218
        }
      });
    });

    const resolved = await resolvePlace(
      {
        id: "goong-place-42",
        label: "Landmark 81",
        secondaryText: "Bình Thạnh, TP. Hồ Chí Minh"
      },
      { fetchImpl: fetchMock as unknown as typeof fetch }
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(resolved).toEqual({
      id: "goong-place-42",
      label: "Landmark 81",
      secondaryText: "Bình Thạnh, TP. Hồ Chí Minh",
      lat: 10.7949,
      lng: 106.7218
    });
  });

  it("returns null safely on HTTP error, network failure, abort, or invalid input", async () => {
    expect(await resolvePlace(null)).toBeNull();
    expect(await resolvePlace({ id: " ", label: "Test" })).toBeNull();

    const httpErr = await resolvePlace(
      { id: "p-1", label: "Place 1" },
      {
        fetchImpl: vi.fn(async () =>
          makeJsonResponse({ error: "Not found" }, 404)
        ) as unknown as typeof fetch
      }
    );
    expect(httpErr).toBeNull();

    const netErr = await resolvePlace(
      { id: "p-2", label: "Place 2" },
      {
        fetchImpl: vi.fn(async () => {
          throw new Error("Network down");
        }) as unknown as typeof fetch
      }
    );
    expect(netErr).toBeNull();

    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn();
    const aborted = await resolvePlace(
      { id: "p-3", label: "Place 3" },
      { signal: controller.signal, fetchImpl: fetchMock as unknown as typeof fetch }
    );
    expect(aborted).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("geoService — searchPlaces validation, abort & error handling (AC-04, AC-06)", () => {
  it("skips fetch for queries shorter than 3 chars or longer than 120 chars after trim", async () => {
    const fetchMock = vi.fn();
    const invalidQueries = [
      "",
      "   ",
      "Q1",
      "  Q1  ",
      "x".repeat(MAX_SEARCH_QUERY_LENGTH + 1)
    ];

    for (const q of invalidQueries) {
      const result = await searchPlaces(q, {
        fetchImpl: fetchMock as unknown as typeof fetch
      });
      expect(result).toEqual({
        provider: null,
        attribution: null,
        results: []
      });
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches /api/geo/autocomplete with trimmed query and normalizes valid items", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      expect(String(input)).toBe("/api/geo/autocomplete?q=Ch%E1%BB%A3+B%E1%BA%BFn+Th%C3%A0nh&limit=5");
      return makeJsonResponse({
        provider: "geoapify",
        attribution: "Powered by Geoapify | © OpenStreetMap contributors",
        results: [
          {
            id: "1",
            label: "Chợ Bến Thành",
            secondaryText: "Quận 1, TP. Hồ Chí Minh",
            lat: 10.7725,
            lng: 106.698
          },
          {
            // 2-step provider suggestion without coordinates is still kept
            id: "2",
            label: "Bến Thành Market (2-step)"
          },
          {
            // Malformed entry missing label is skipped
            id: "3",
            label: "   "
          }
        ]
      });
    });

    const result = await searchPlaces("  Chợ Bến Thành  ", {
      limit: 5,
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      provider: "geoapify",
      attribution: "Powered by Geoapify | © OpenStreetMap contributors",
      results: [
        {
          id: "1",
          label: "Chợ Bến Thành",
          secondaryText: "Quận 1, TP. Hồ Chí Minh",
          lat: 10.7725,
          lng: 106.698
        },
        {
          id: "2",
          label: "Bến Thành Market (2-step)"
        }
      ]
    });
  });

  it("handles pre-aborted and in-flight AbortController cancellations cleanly", async () => {
    // 1. Pre-aborted signal does not call fetch
    const preAborted = new AbortController();
    preAborted.abort();
    const noCallFetch = vi.fn();
    const preResult = await searchPlaces("Quận 1", {
      signal: preAborted.signal,
      fetchImpl: noCallFetch as unknown as typeof fetch
    });
    expect(noCallFetch).not.toHaveBeenCalled();
    expect(preResult).toEqual({
      provider: null,
      attribution: null,
      results: [],
      aborted: true
    });

    // 2. In-flight abort cancels fetch and resolves safely with aborted: true
    const inFlightController = new AbortController();
    const hangingFetch = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("Request aborted");
            err.name = "AbortError";
            reject(err);
          });
        })
    );

    const pending = searchPlaces("Sân bay Tân Sơn Nhất", {
      signal: inFlightController.signal,
      fetchImpl: hangingFetch as unknown as typeof fetch
    });
    inFlightController.abort();

    const result = await pending;
    expect(hangingFetch).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      provider: null,
      attribution: null,
      results: [],
      aborted: true
    });
  });

  it("gracefully degrades to failed: true on HTTP 429/5xx, invalid JSON, or network error", async () => {
    for (const status of [429, 500, 502, 503, 504]) {
      const res = await searchPlaces("Quận 1", {
        fetchImpl: vi.fn(async () =>
          makeJsonResponse({ error: "Upstream error" }, status)
        ) as unknown as typeof fetch
      });
      expect(res).toEqual({
        provider: null,
        attribution: null,
        results: [],
        failed: true
      });
    }

    const badJson = await searchPlaces("Quận 1", {
      fetchImpl: vi.fn(async () => new Response("not-json", { status: 200 })) as unknown as typeof fetch
    });
    expect(badJson.failed).toBe(true);
    expect(badJson.results).toEqual([]);

    const netError = await searchPlaces("Quận 1", {
      fetchImpl: vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }) as unknown as typeof fetch
    });
    expect(netError.failed).toBe(true);
    expect(netError.results).toEqual([]);
  });
});
