import { resolve } from "node:path";
import { loadEnv } from "vite";

export function supabaseBrowserEnv(mode: string, appDirectory: string) {
  const { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = loadEnv(
    mode,
    resolve(appDirectory, "../.."),
    ["VITE_SUPABASE_URL", "VITE_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]
  );
  const url = VITE_SUPABASE_URL?.trim();
  const key = VITE_SUPABASE_ANON_KEY?.trim();
  const serviceKey = SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && (!isSupabaseUrl(url) || (serviceKey && url.includes(serviceKey)))) {
    throw new Error("VITE_SUPABASE_URL phải là URL HTTP(S) của dự án Supabase.");
  }
  if (key && !isPublicKey(key)) {
    throw new Error("VITE_SUPABASE_ANON_KEY phải là khóa anon hoặc publishable.");
  }

  return {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(url ?? ""),
    "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(key ?? "")
  };
}

function isSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return (url.protocol === "https:" || (url.protocol === "http:" && loopback)) &&
      !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

function isPublicKey(key: string): boolean {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) return false;

  try {
    const payload = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8"));
    return payload?.role === "anon";
  } catch {
    return false;
  }
}
