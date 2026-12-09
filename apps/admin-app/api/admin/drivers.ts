import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleAdminDriversRequest, type AdminSupabaseLike } from "./_handler";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const supabaseUrl =
    process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({
      error: "Thiếu cấu hình SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trên server."
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const adapter: AdminSupabaseLike = {
    auth: supabase.auth,
    async getProfileById(id) {
      const { data } = await supabase
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", id)
        .single();
      return data ?? null;
    },
    async insertDriverProfile(row) {
      const { data, error } = await supabase
        .from("profiles")
        .insert(row)
        .select("*")
        .single();
      return { data: data ?? null, error: error ? { message: error.message } : null };
    },
    async updateDriverProfile(id, updates) {
      if (Object.keys(updates).length === 0) {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", id)
          .single();
        return { data: data ?? null, error: error ? { message: error.message } : null };
      }
      const { data, error } = await supabase
        .from("profiles")
        .update(updates)
        .eq("id", id)
        .eq("role", "DRIVER")
        .select("*")
        .single();
      return { data: data ?? null, error: error ? { message: error.message } : null };
    }
  };

  const result = await handleAdminDriversRequest(
    {
      method: req.method || "GET",
      authorization: req.headers.authorization,
      body: req.body
    },
    adapter
  );

  return res.status(result.status).json(result.body);
}
