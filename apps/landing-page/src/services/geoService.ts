export const MIN_SEARCH_QUERY_LENGTH = 3;
export const MAX_SEARCH_QUERY_LENGTH = 120;

export const EARTH_RADIUS_KM = 6371;
export const URBAN_DISTANCE_THRESHOLD_KM = 25;
export const URBAN_ROAD_FACTOR = 1.3;
export const INTERCITY_ROAD_FACTOR = 1.2;

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export interface GeoPlaceSuggestion {
  id: string;
  label: string;
  secondaryText?: string;
  lat?: number;
  lng?: number;
}

export interface GeoResolvedPlace extends GeoPlaceSuggestion {
  lat: number;
  lng: number;
}

export interface GeoSearchResult {
  provider: string | null;
  attribution: string | null;
  results: GeoPlaceSuggestion[];
  aborted?: boolean;
  failed?: boolean;
}

export interface GeoSearchOptions {
  signal?: AbortSignal;
  limit?: number;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}

export interface GeoResolveOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function isValidCoordinates(
  coords: unknown
): coords is GeoCoordinates {
  if (!coords || typeof coords !== "object") return false;
  const { lat, lng } = coords as { lat?: unknown; lng?: unknown };
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function normalizeSuggestion(raw: unknown): GeoPlaceSuggestion | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = asNonEmptyString(record.id);
  const label = asNonEmptyString(record.label);
  if (!id || !label) return null;

  const secondaryText = asNonEmptyString(record.secondaryText);
  const suggestion: GeoPlaceSuggestion = { id, label };
  if (secondaryText) {
    suggestion.secondaryText = secondaryText;
  }

  if (isValidCoordinates({ lat: record.lat, lng: record.lng })) {
    suggestion.lat = record.lat as number;
    suggestion.lng = record.lng as number;
  }

  return suggestion;
}

function buildApiUrl(
  endpointPath: string,
  params: URLSearchParams,
  baseUrl?: string
): string {
  const prefix = baseUrl ? baseUrl.replace(/\/+$/, "") : "";
  return `${prefix}${endpointPath}?${params.toString()}`;
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return err instanceof Error && err.name === "AbortError";
}

function resolveFetch(fetchImpl?: typeof fetch): typeof fetch | null {
  if (fetchImpl) return fetchImpl;
  return typeof globalThis.fetch === "function" ? globalThis.fetch : null;
}

export async function searchPlaces(
  query: string,
  options: GeoSearchOptions = {}
): Promise<GeoSearchResult> {
  if (typeof query !== "string") {
    return { provider: null, attribution: null, results: [] };
  }

  const trimmed = query.trim();
  if (
    trimmed.length < MIN_SEARCH_QUERY_LENGTH ||
    trimmed.length > MAX_SEARCH_QUERY_LENGTH
  ) {
    return { provider: null, attribution: null, results: [] };
  }

  if (options.signal?.aborted) {
    return { provider: null, attribution: null, results: [], aborted: true };
  }

  const fetchFn = resolveFetch(options.fetchImpl);
  if (!fetchFn) {
    return { provider: null, attribution: null, results: [], failed: true };
  }

  const params = new URLSearchParams({ q: trimmed });
  if (
    typeof options.limit === "number" &&
    Number.isInteger(options.limit) &&
    options.limit > 0
  ) {
    params.set("limit", String(options.limit));
  }

  const url = buildApiUrl("/api/geo/autocomplete", params, options.baseUrl);

  try {
    const response = await fetchFn(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: options.signal
    });

    if (!response.ok) {
      return { provider: null, attribution: null, results: [], failed: true };
    }

    const payload = (await response.json()) as Record<string, unknown> | null;
    if (!payload || typeof payload !== "object" || !Array.isArray(payload.results)) {
      return { provider: null, attribution: null, results: [], failed: true };
    }

    const results: GeoPlaceSuggestion[] = [];
    for (const item of payload.results) {
      const normalized = normalizeSuggestion(item);
      if (normalized) results.push(normalized);
    }

    return {
      provider: asNonEmptyString(payload.provider) ?? null,
      attribution: asNonEmptyString(payload.attribution) ?? null,
      results
    };
  } catch (err) {
    if (isAbortError(err, options.signal)) {
      return { provider: null, attribution: null, results: [], aborted: true };
    }
    return { provider: null, attribution: null, results: [], failed: true };
  }
}

export async function resolvePlace(
  item: GeoPlaceSuggestion | null | undefined,
  options: GeoResolveOptions = {}
): Promise<GeoResolvedPlace | null> {
  if (!item || typeof item !== "object") return null;

  const id = asNonEmptyString(item.id);
  const label = asNonEmptyString(item.label);
  if (!id || !label) return null;

  const secondaryText = asNonEmptyString(item.secondaryText);

  if (isValidCoordinates({ lat: item.lat, lng: item.lng })) {
    const resolved: GeoResolvedPlace = {
      id,
      label,
      lat: item.lat as number,
      lng: item.lng as number
    };
    if (secondaryText) {
      resolved.secondaryText = secondaryText;
    }
    return resolved;
  }

  if (options.signal?.aborted) {
    return null;
  }

  const fetchFn = resolveFetch(options.fetchImpl);
  if (!fetchFn) {
    return null;
  }

  const params = new URLSearchParams({ id });
  const url = buildApiUrl("/api/geo/place", params, options.baseUrl);

  try {
    const response = await fetchFn(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: options.signal
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as Record<string, unknown> | null;
    if (!payload || typeof payload !== "object") {
      return null;
    }

    const placeRaw =
      payload.place && typeof payload.place === "object"
        ? (payload.place as Record<string, unknown>)
        : null;
    if (!placeRaw) return null;

    if (!isValidCoordinates({ lat: placeRaw.lat, lng: placeRaw.lng })) {
      return null;
    }

    const resolvedSecondary =
      asNonEmptyString(placeRaw.secondaryText) ?? secondaryText;
    const resolved: GeoResolvedPlace = {
      id: asNonEmptyString(placeRaw.id) ?? id,
      label: asNonEmptyString(placeRaw.label) ?? label,
      lat: placeRaw.lat as number,
      lng: placeRaw.lng as number
    };
    if (resolvedSecondary) {
      resolved.secondaryText = resolvedSecondary;
    }
    return resolved;
  } catch {
    return null;
  }
}

export function calculateHaversineKm(
  from: GeoCoordinates,
  to: GeoCoordinates
): number | null {
  if (!isValidCoordinates(from) || !isValidCoordinates(to)) {
    return null;
  }

  if (from.lat === to.lat && from.lng === to.lng) {
    return 0;
  }

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const a =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  return EARTH_RADIUS_KM * c;
}

export function estimateDistanceKm(
  from: GeoCoordinates,
  to: GeoCoordinates
): number | null {
  const rawKm = calculateHaversineKm(from, to);
  if (rawKm === null) return null;
  if (rawKm === 0) return 0;

  const factor =
    rawKm <= URBAN_DISTANCE_THRESHOLD_KM
      ? URBAN_ROAD_FACTOR
      : INTERCITY_ROAD_FACTOR;

  return rawKm * factor;
}
