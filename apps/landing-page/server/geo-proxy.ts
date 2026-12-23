export const DEFAULT_GEO_PROVIDER = "geoapify" as const;
export const GEOAPIFY_ATTRIBUTION =
  "";

const GEOAPIFY_AUTOCOMPLETE_URL =
  "https://api.geoapify.com/v1/geocode/autocomplete";
const GEOAPIFY_PLACE_DETAILS_URL =
  "https://api.geoapify.com/v2/place-details";

export const MIN_QUERY_LENGTH = 3;
export const MAX_QUERY_LENGTH = 120;
export const MAX_PLACE_ID_LENGTH = 256;
export const DEFAULT_LIMIT = 5;
export const MAX_LIMIT = 10;
export const DEFAULT_TIMEOUT_MS = 5000;

export const HCMC_BIAS_LAT = 10.7769;
export const HCMC_BIAS_LNG = 106.7009;
export const DEFAULT_COUNTRY_CODE = "vn";

export type SupportedGeoProvider = "geoapify";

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

export interface GeoAutocompleteResponse {
  provider: SupportedGeoProvider;
  attribution: string;
  results: GeoPlaceSuggestion[];
}

export interface GeoPlaceResponse {
  provider: SupportedGeoProvider;
  attribution: string;
  place: GeoResolvedPlace;
}

export interface GeoErrorBody {
  error: string;
  code: string;
}

export interface GeoProxyDependencies {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  onError?: (context: string, detail: string) => void;
}

interface GeoProviderExecutionContext {
  env: Record<string, string | undefined>;
  fetchImpl: typeof fetch;
  timeoutMs: number;
  secrets: string[];
}

interface GeoProviderAdapter {
  readonly id: SupportedGeoProvider;
  readonly attribution: string;
  autocomplete(
    params: { query: string; limit: number },
    ctx: GeoProviderExecutionContext
  ): Promise<GeoPlaceSuggestion[]>;
  getPlaceDetails(
    params: { id: string },
    ctx: GeoProviderExecutionContext
  ): Promise<GeoResolvedPlace | null>;
}

class GeoProxyError extends Error {
  readonly status: number;
  readonly code: string;
  readonly publicMessage: string;

  constructor(status: number, code: string, publicMessage: string) {
    super(code);
    this.name = "GeoProxyError";
    this.status = status;
    this.code = code;
    this.publicMessage = publicMessage;
  }
}

function jsonResponse(
  body: GeoAutocompleteResponse | GeoPlaceResponse | GeoErrorBody,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  return Response.json(body, { status, headers });
}

function sanitizeLogText(text: string, secrets: string[]): string {
  let sanitized = text.replace(/([?&]apiKey=)[^&\s]+/gi, "$1[REDACTED]");
  for (const secret of secrets) {
    if (secret) {
      sanitized = sanitized.split(secret).join("[REDACTED]");
    }
  }
  return sanitized;
}

function defaultLogError(context: string, detail: string): void {
  console.error(`[${context}] ${detail}`);
}

export function resolveProviderName(
  env: Record<string, string | undefined>
): string {
  const raw = env.GEO_PROVIDER?.trim().toLowerCase();
  return raw ? raw : DEFAULT_GEO_PROVIDER;
}

export function validateAutocompleteQuery(
  raw: string | null
): { ok: true; query: string } | { ok: false; error: string } {
  const query = (raw ?? "").trim();
  if (query.length < MIN_QUERY_LENGTH) {
    return {
      ok: false,
      error: `Truy vấn địa chỉ phải có ít nhất ${MIN_QUERY_LENGTH} ký tự.`
    };
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return {
      ok: false,
      error: `Truy vấn địa chỉ không được vượt quá ${MAX_QUERY_LENGTH} ký tự.`
    };
  }
  return { ok: true, query };
}

export function validatePlaceId(
  raw: string | null
): { ok: true; id: string } | { ok: false; error: string } {
  const id = (raw ?? "").trim();
  if (
    id.length === 0 ||
    id.length > MAX_PLACE_ID_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(id)
  ) {
    return {
      ok: false,
      error: "Mã địa điểm không hợp lệ."
    };
  }
  return { ok: true, id };
}

export function parseLimit(raw: string | null): number {
  if (!raw) return DEFAULT_LIMIT;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_LIMIT;
  return Math.min(parsed, MAX_LIMIT);
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isValidCoordinates(lat: unknown, lng: unknown): lat is number {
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

function normalizeGeoapifyRecord(
  raw: unknown,
  index: number
): GeoResolvedPlace | null {
  if (!raw || typeof raw !== "object") return null;

  const record = raw as Record<string, unknown>;
  const props =
    record.properties && typeof record.properties === "object"
      ? (record.properties as Record<string, unknown>)
      : record;

  let lat: unknown = props.lat;
  let lng: unknown = props.lon ?? props.lng;

  if (
    (!isValidCoordinates(lat, lng)) &&
    record.geometry &&
    typeof record.geometry === "object"
  ) {
    const coords = (record.geometry as Record<string, unknown>).coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      lng = coords[0];
      lat = coords[1];
    }
  }

  if (!isValidCoordinates(lat, lng)) return null;
  const validLat = lat as number;
  const validLng = lng as number;

  const addressLine1 = asNonEmptyString(props.address_line1);
  const addressLine2 = asNonEmptyString(props.address_line2);
  const formatted = asNonEmptyString(props.formatted);
  const name = asNonEmptyString(props.name);

  let label: string | undefined;
  let secondaryText: string | undefined;

  if (addressLine1) {
    label = addressLine1;
    if (addressLine2 && addressLine2 !== addressLine1) {
      secondaryText = addressLine2;
    }
  } else if (formatted) {
    label = formatted;
  } else if (name) {
    label = name;
  }

  if (!label) return null;

  const id =
    asNonEmptyString(props.place_id) ??
    asNonEmptyString(record.id) ??
    `geoapify:${validLat},${validLng}:${index}`;

  const result: GeoResolvedPlace = {
    id,
    label,
    lat: validLat,
    lng: validLng
  };
  if (secondaryText) {
    result.secondaryText = secondaryText;
  }
  return result;
}

function extractGeoapifyItems(payload: unknown): unknown[] {
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  if (Array.isArray(obj.results)) return obj.results;
  if (Array.isArray(obj.features)) return obj.features;
  return [];
}

async function fetchWithTimeout(
  url: string,
  ctx: GeoProviderExecutionContext
): Promise<Response> {
  const controller = new AbortController();
  const timeoutMs = Math.max(1, ctx.timeoutMs);
  let didTimeout = false;

  const timer = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await ctx.fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal
    });
  } catch (err) {
    const isAbort =
      didTimeout ||
      (err instanceof Error &&
        (err.name === "AbortError" || err.name === "TimeoutError"));
    if (isAbort) {
      throw new GeoProxyError(
        504,
        "UPSTREAM_TIMEOUT",
        "Hết thời gian chờ phản hồi từ dịch vụ bản đồ."
      );
    }
    throw new GeoProxyError(
      502,
      "UPSTREAM_ERROR",
      "Không thể kết nối dịch vụ gợi ý địa chỉ lúc này."
    );
  } finally {
    clearTimeout(timer);
  }
}

async function parseUpstreamJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new GeoProxyError(
      502,
      "UPSTREAM_ERROR",
      "Phản hồi từ dịch vụ bản đồ không hợp lệ."
    );
  }
}

function assertGeoapifyApiKey(ctx: GeoProviderExecutionContext): string {
  const apiKey = ctx.env.GEOAPIFY_API_KEY?.trim() ?? "";
  if (!apiKey) {
    throw new GeoProxyError(
      503,
      "PROVIDER_NOT_CONFIGURED",
      "Dịch vụ gợi ý địa chỉ tạm thời chưa sẵn sàng."
    );
  }
  ctx.secrets.push(apiKey);
  return apiKey;
}

function mapUpstreamStatusError(status: number): GeoProxyError {
  if (status === 429) {
    return new GeoProxyError(
      429,
      "RATE_LIMITED",
      "Dịch vụ gợi ý địa chỉ đang quá tải, vui lòng thử lại sau."
    );
  }
  return new GeoProxyError(
    502,
    "UPSTREAM_ERROR",
    "Không thể tải dữ liệu địa chỉ lúc này."
  );
}

const geoapifyAdapter: GeoProviderAdapter = {
  id: "geoapify",
  attribution: GEOAPIFY_ATTRIBUTION,

  async autocomplete({ query, limit }, ctx) {
    const apiKey = assertGeoapifyApiKey(ctx);
    const params = new URLSearchParams({
      text: query,
      format: "json",
      lang: "vi",
      limit: String(limit),
      filter: `countrycode:${DEFAULT_COUNTRY_CODE}`,
      bias: `proximity:${HCMC_BIAS_LNG},${HCMC_BIAS_LAT}`,
      apiKey
    });

    const response = await fetchWithTimeout(
      `${GEOAPIFY_AUTOCOMPLETE_URL}?${params.toString()}`,
      ctx
    );

    if (!response.ok) {
      throw mapUpstreamStatusError(response.status);
    }

    const payload = await parseUpstreamJson(response);
    const rawItems = extractGeoapifyItems(payload);
    const normalized: GeoPlaceSuggestion[] = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const item = normalizeGeoapifyRecord(rawItems[i], i);
      if (item) normalized.push(item);
    }
    return normalized;
  },

  async getPlaceDetails({ id }, ctx) {
    const apiKey = assertGeoapifyApiKey(ctx);
    const params = new URLSearchParams({
      id,
      lang: "vi",
      apiKey
    });

    const response = await fetchWithTimeout(
      `${GEOAPIFY_PLACE_DETAILS_URL}?${params.toString()}`,
      ctx
    );

    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw mapUpstreamStatusError(response.status);
    }

    const payload = await parseUpstreamJson(response);
    const rawItems = extractGeoapifyItems(payload);
    for (let i = 0; i < rawItems.length; i += 1) {
      const item = normalizeGeoapifyRecord(rawItems[i], i);
      if (item) return item;
    }
    return null;
  }
};

const PROVIDER_REGISTRY: Record<string, GeoProviderAdapter | undefined> = {
  geoapify: geoapifyAdapter
};

function resolveAdapter(
  env: Record<string, string | undefined>
): GeoProviderAdapter {
  const providerName = resolveProviderName(env);
  const adapter = PROVIDER_REGISTRY[providerName];
  if (!adapter) {
    throw new GeoProxyError(
      501,
      "UNSUPPORTED_PROVIDER",
      "Nhà cung cấp bản đồ chưa được hỗ trợ."
    );
  }
  return adapter;
}

function handleUnexpectedError(
  context: string,
  err: unknown,
  secrets: string[],
  onError: (context: string, detail: string) => void
): Response {
  if (err instanceof GeoProxyError) {
    if (err.status >= 500 || err.status === 429) {
      onError(context, err.code);
    }
    return jsonResponse({ error: err.publicMessage, code: err.code }, err.status);
  }

  const rawDetail = err instanceof Error ? err.message : "unknown error";
  onError(context, sanitizeLogText(rawDetail, secrets));
  return jsonResponse(
    {
      error: "Không thể xử lý yêu cầu địa chỉ lúc này.",
      code: "INTERNAL_ERROR"
    },
    500
  );
}

export async function handleGeoAutocompleteRequest(
  request: Request,
  deps: GeoProxyDependencies = {}
): Promise<Response> {
  if (request.method !== "GET") {
    return jsonResponse(
      { error: "Method Not Allowed", code: "METHOD_NOT_ALLOWED" },
      405,
      { Allow: "GET" }
    );
  }

  const url = new URL(request.url);
  const rawQuery = url.searchParams.get("q") ?? url.searchParams.get("text");
  const validation = validateAutocompleteQuery(rawQuery);
  if (!validation.ok) {
    return jsonResponse(
      { error: validation.error, code: "INVALID_QUERY" },
      400
    );
  }

  const limit = parseLimit(url.searchParams.get("limit"));
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const onError = deps.onError ?? defaultLogError;
  const secrets: string[] = [];

  try {
    const adapter = resolveAdapter(env);
    const results = await adapter.autocomplete(
      { query: validation.query, limit },
      { env, fetchImpl, timeoutMs, secrets }
    );

    return jsonResponse(
      {
        provider: adapter.id,
        attribution: adapter.attribution,
        results
      },
      200
    );
  } catch (err) {
    return handleUnexpectedError("api/geo/autocomplete", err, secrets, onError);
  }
}

export async function handleGeoPlaceRequest(
  request: Request,
  deps: GeoProxyDependencies = {}
): Promise<Response> {
  if (request.method !== "GET") {
    return jsonResponse(
      { error: "Method Not Allowed", code: "METHOD_NOT_ALLOWED" },
      405,
      { Allow: "GET" }
    );
  }

  const url = new URL(request.url);
  const rawId = url.searchParams.get("id") ?? url.searchParams.get("placeId");
  const validation = validatePlaceId(rawId);
  if (!validation.ok) {
    return jsonResponse(
      { error: validation.error, code: "INVALID_PLACE_ID" },
      400
    );
  }

  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const onError = deps.onError ?? defaultLogError;
  const secrets: string[] = [];

  try {
    const adapter = resolveAdapter(env);
    const place = await adapter.getPlaceDetails(
      { id: validation.id },
      { env, fetchImpl, timeoutMs, secrets }
    );

    if (!place) {
      return jsonResponse(
        { error: "Không tìm thấy thông tin địa điểm.", code: "PLACE_NOT_FOUND" },
        404
      );
    }

    return jsonResponse(
      {
        provider: adapter.id,
        attribution: adapter.attribution,
        place
      },
      200
    );
  } catch (err) {
    return handleUnexpectedError("api/geo/place", err, secrets, onError);
  }
}
