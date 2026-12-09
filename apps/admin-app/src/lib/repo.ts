import { createRepository } from "@bookcar/shared";

export const repo = createRepository({
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  demoApiUrl: import.meta.env.VITE_DEMO_API_URL,
  adminApiBaseUrl: ""
});
