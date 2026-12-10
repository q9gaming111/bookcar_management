/**
 * Bootstrap the first ADMIN account on a Supabase project.
 *
 * - No hardcoded credentials and no sample data: phone / password / name come
 *   from server-side environment variables only (never VITE_*).
 * - Uses SUPABASE_SERVICE_ROLE_KEY; run only from a trusted operator machine.
 *
 * Usage:
 *   BOOTSTRAP_ADMIN_PHONE=09xxxxxxxx \
 *   BOOTSTRAP_ADMIN_PASSWORD='<tối thiểu 12 ký tự>' \
 *   BOOTSTRAP_ADMIN_FULL_NAME='Họ tên quản trị' \
 *   npm run supabase:bootstrap-admin
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  isValidVietnamPhone,
  normalizePhone,
  phoneToInternalEmail
} from "../packages/shared/src/phone-auth";

const MIN_ADMIN_PASSWORD_LENGTH = 12;

for (const envFile of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), envFile);
  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readConfig() {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const rawPhone = process.env.BOOTSTRAP_ADMIN_PHONE?.trim() || "";
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || "";
  const fullName = process.env.BOOTSTRAP_ADMIN_FULL_NAME?.trim() || "";

  if (!supabaseUrl || !serviceRoleKey) {
    fail(
      "Thiếu SUPABASE_URL (hoặc VITE_SUPABASE_URL) / SUPABASE_SERVICE_ROLE_KEY trong môi trường (.env.local / .env)."
    );
  }
  if (!rawPhone || !isValidVietnamPhone(rawPhone)) {
    fail("BOOTSTRAP_ADMIN_PHONE thiếu hoặc không hợp lệ (VD: 09xxxxxxxx).");
  }
  if (fullName.length < 2) {
    fail("BOOTSTRAP_ADMIN_FULL_NAME thiếu (tối thiểu 2 ký tự).");
  }
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    fail(
      `BOOTSTRAP_ADMIN_PASSWORD phải có tối thiểu ${MIN_ADMIN_PASSWORD_LENGTH} ký tự.`
    );
  }
  if (/^(.)\1+$/.test(password) || /^\d+$/.test(password)) {
    fail("BOOTSTRAP_ADMIN_PASSWORD quá yếu (không dùng toàn chữ số hoặc lặp một ký tự).");
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    phone: normalizePhone(rawPhone),
    password,
    fullName
  };
}

async function main() {
  const cfg = readConfig();
  const supabase = createClient(cfg.supabaseUrl, cfg.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // Only a newly created Auth identity may receive the bootstrap ADMIN role.
  const { data, error } = await supabase.auth.admin.createUser({
    email: phoneToInternalEmail(cfg.phone),
    password: cfg.password,
    email_confirm: true
  });
  if (error || !data.user) {
    fail("Không thể tạo tài khoản đăng nhập mới. Kiểm tra cấu hình và số điện thoại.");
  }

  const { error: profileError } = await supabase.from("profiles").insert({
    id: data.user.id,
    phone: cfg.phone,
    full_name: cfg.fullName,
    role: "ADMIN",
    is_active: true,
    license_class: null,
    license_number: null,
    experience_years: null,
    home_area: null,
    driver_status: "OFFLINE"
  });
  if (profileError) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(data.user.id);
    fail(cleanupError
      ? "Không thể lưu hồ sơ ADMIN hoặc xóa tài khoản vừa tạo. Kiểm tra Supabase Auth."
      : "Không thể lưu hồ sơ ADMIN. Tài khoản vừa tạo đã được xóa.");
  }

  console.log("Tài khoản ADMIN đã được tạo.");
}

main().catch(() => {
  fail("Bootstrap ADMIN thất bại. Kiểm tra cấu hình Supabase.");
});
