import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const phoneNames = ["VITE_HOTLINE", "VITE_SECONDARY_HOTLINE"];
  const publicNames = [...phoneNames, "VITE_ZALO_URL", "VITE_FACEBOOK_URL", "VITE_TIKTOK_URL"];
  const env = loadEnv(mode, __dirname, [...publicNames, "SUPABASE_SERVICE_ROLE_KEY"]);
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const publicValues = publicNames.map((name) => {
    const value = env[name]?.trim() ?? "";
    if (value && (value.includes("sb_secret_") || (serviceKey && value.includes(serviceKey)))) {
      throw new Error(`${name} chứa giá trị dành riêng cho server.`);
    }
    if (value) {
      if (phoneNames.includes(name)) {
        if (!/^\+?[0-9 ().-]+$/.test(value) || !/\d/.test(value)) {
          throw new Error(`${name} phải là số điện thoại.`);
        }
      } else if (!isHttpsLink(value)) {
        throw new Error(`${name} phải là liên kết HTTPS.`);
      }
    }
    return [`import.meta.env.${name}`, JSON.stringify(value)];
  });
  return {
    envPrefix: [],
    define: Object.fromEntries(publicValues),
    plugins: [react(), tailwindcss()]
  };
});

function isHttpsLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
