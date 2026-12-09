import { DemoHttpRepository } from "./demo-repo";
import type { BookingRepository } from "./repository";
import { createSupabaseClient } from "./supabase-client";
import { SupabaseRepository } from "./supabase-repo";

export interface RepositoryEnvConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  demoApiUrl?: string;
  adminApiBaseUrl?: string;
}

export function createRepository(config: RepositoryEnvConfig): BookingRepository {
  const url = config.supabaseUrl?.trim();
  const anonKey = config.supabaseAnonKey?.trim();

  if (url && anonKey) {
    const client = createSupabaseClient(url, anonKey);
    return new SupabaseRepository(client, config.adminApiBaseUrl ?? "");
  }

  return new DemoHttpRepository(
    config.demoApiUrl?.trim() || "http://localhost:4000"
  );
}
