import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { supabaseBrowserEnv } from "../vite-supabase-env";

export default defineConfig(({ mode }) => ({
  envDir: "../..",
  envPrefix: [],
  define: supabaseBrowserEnv(mode, __dirname),
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    strictPort: true
  }
}));
