import { createClient } from "@supabase/supabase-js";
import { handleAdminDriversRequest, type AdminSupabaseLike } from "../../server/drivers-handler.js";

function json(body: Record<string, unknown>, status: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (status === 405) headers.set("Allow", "POST, PATCH, DELETE");
  return Response.json(body, { status, headers });
}

function createAdapter(): AdminSupabaseLike {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase server configuration");
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  return {
    auth: supabase.auth,
    async getProfileById(id) {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, role, is_active, deleted_at")
        .eq("id", id)
        .maybeSingle();
      if (error) {
        throw new Error(`profiles query failed: ${error.message}`);
      }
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
          .eq("role", "DRIVER")
          .is("deleted_at", null)
          .single();
        return { data: data ?? null, error: error ? { message: error.message } : null };
      }
      const { data, error } = await supabase
        .from("profiles")
        .update(updates)
        .eq("id", id)
        .eq("role", "DRIVER")
        .is("deleted_at", null)
        .select("*")
        .single();
      return { data: data ?? null, error: error ? { message: error.message } : null };
    },
    async softDeleteDrivers(ids) {
      const { data, error } = await supabase.rpc("soft_delete_drivers", {
        p_driver_ids: ids
      });
      return { data, error };
    },
    async restoreDriverProfile(id, previous) {
      const { error } = await supabase
        .from("profiles")
        .update({ ...previous, deleted_at: null })
        .eq("id", id)
        .eq("role", "DRIVER")
        .not("deleted_at", "is", null)
        .select("id")
        .single();
      return { error };
    }
  };
}

export default {
  async fetch(request: Request) {
    if (!["POST", "PATCH", "DELETE"].includes(request.method)) {
      return json({ error: "Method Not Allowed" }, 405);
    }

    const authorization = request.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ") || !authorization.slice(7).trim()) {
      return json({ error: "Thiếu token xác thực." }, 401);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Dữ liệu JSON không hợp lệ." }, 400);
    }

    try {
      const result = await handleAdminDriversRequest(
        { method: request.method, authorization, body },
        createAdapter()
      );
      return json(result.body, result.status);
    } catch (err) {
      console.error(
        "[api/admin/drivers] failed:",
        err instanceof Error ? err.message : "unknown error"
      );
      return json({ error: "Không thể xử lý yêu cầu." }, 500);
    }
  }
};
