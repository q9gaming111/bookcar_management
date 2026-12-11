import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { supabaseBrowserEnv } from "../vite-supabase-env";
import driversApi from "./api/admin/drivers";

function localAdminApiPlugin(mode: string): Plugin {
  return {
    name: "bookcar-local-admin-api",
    configureServer(server) {
      const serverEnv = loadEnv(mode, resolve(__dirname, "../.."), [
        "SUPABASE_URL",
        "VITE_SUPABASE_URL",
        "SUPABASE_SERVICE_ROLE_KEY"
      ]);
      for (const [key, value] of Object.entries(serverEnv)) {
        if (value && !process.env[key]) {
          process.env[key] = value;
        }
      }

      server.middlewares.use("/api/admin/drivers", async (req, res, next) => {
        const pathname = new URL(req.url || "/", "http://localhost").pathname;
        if (pathname !== "/" && pathname !== "") {
          next();
          return;
        }

        try {
          const method = req.method || "GET";
          const chunks: Buffer[] = [];
          if (method !== "GET" && method !== "HEAD") {
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
          }

          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (Array.isArray(value)) {
              for (const item of value) headers.append(key, item);
            } else if (value !== undefined) {
              headers.set(key, value);
            }
          }

          const request = new Request("http://localhost/api/admin/drivers", {
            method,
            headers,
            body: chunks.length > 0 ? Buffer.concat(chunks) : undefined
          });

          const response = await driversApi.fetch(request);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          res.end(await response.text());
        } catch {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Không thể xử lý yêu cầu." }));
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => ({
  envDir: "../..",
  envPrefix: [],
  define: supabaseBrowserEnv(mode, __dirname),
  plugins: [react(), tailwindcss(), localAdminApiPlugin(mode)],
  server: {
    port: 5174,
    strictPort: true
  }
}));
