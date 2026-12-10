import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { supabaseBrowserEnv } from "../vite-supabase-env";

export default defineConfig(({ mode }) => ({
  envDir: "../..",
  envPrefix: [],
  define: supabaseBrowserEnv(mode, __dirname),
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon-192.svg", "icon-512.svg"],
      manifest: {
        name: "BookCar Tài Xế Lái Hộ",
        short_name: "BookCar Lái Hộ",
        description:
          "Ứng dụng nhận cuốc lái xe hộ và bàn giao xe khách dành cho tài xế",
        theme_color: "#2563eb",
        background_color: "#f8fafc",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "icon-192.svg",
            sizes: "192x192",
            type: "image/svg+xml"
          },
          {
            src: "icon-512.svg",
            sizes: "512x512",
            type: "image/svg+xml",
            purpose: "any maskable"
          }
        ]
      }
    })
  ],
  server: {
    port: 5173,
    strictPort: true
  }
}));
