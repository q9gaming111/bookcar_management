import { resolve } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Plugin } from "vite";
import {
  handleGeoAutocompleteRequest,
  handleGeoPlaceRequest
} from "./geo-proxy";

const GEO_SERVER_ENV_KEYS = ["GEO_PROVIDER", "GEOAPIFY_API_KEY"] as const;

export function resolveLocalGeoEnv(
  mode: string,
  appDir: string,
  baseEnv: Record<string, string | undefined> = process.env
): Record<string, string | undefined> {
  const repoRoot = resolve(appDir, "../..");
  const rootEnv = loadEnv(mode, repoRoot, [...GEO_SERVER_ENV_KEYS]);
  const appEnv = loadEnv(mode, appDir, [...GEO_SERVER_ENV_KEYS]);
  const env: Record<string, string | undefined> = {};

  for (const key of GEO_SERVER_ENV_KEYS) {
    const value =
      baseEnv[key]?.trim() || appEnv[key]?.trim() || rootEnv[key]?.trim();
    if (value) {
      env[key] = value;
    }
  }
  return env;
}

export async function handleLocalGeoMiddleware(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
  mode: string,
  appDir: string
): Promise<void> {
  const parsed = new URL(req.url || "/", "http://localhost");
  const isAutocomplete = parsed.pathname === "/api/geo/autocomplete";
  const isPlace = parsed.pathname === "/api/geo/place";

  if (!isAutocomplete && !isPlace) {
    next();
    return;
  }

  try {
    const method = req.method || "GET";
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) {
        for (const item of value) headers.append(key, item);
      } else if (value !== undefined) {
        headers.set(key, value);
      }
    }

    const request = new Request(
      `http://localhost${parsed.pathname}${parsed.search}`,
      { method, headers }
    );
    const env = resolveLocalGeoEnv(mode, appDir);
    const response = isAutocomplete
      ? await handleGeoAutocompleteRequest(request, { env })
      : await handleGeoPlaceRequest(request, { env });

    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    res.end(await response.text());
  } catch {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(
      JSON.stringify({
        error: "Không thể xử lý yêu cầu địa chỉ lúc này.",
        code: "INTERNAL_ERROR"
      })
    );
  }
}

export function localGeoApiPlugin(mode: string, appDir: string): Plugin {
  const middleware = (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void
  ) => {
    void handleLocalGeoMiddleware(req, res, next, mode, appDir);
  };

  return {
    name: "bookcar-local-geo-api",
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    }
  };
}
