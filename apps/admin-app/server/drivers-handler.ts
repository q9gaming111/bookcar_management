import { z } from "zod";

const INTERNAL_DOMAIN = "bookcar.internal";

function normalizePhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("+84")) return "0" + cleaned.slice(3);
  if (cleaned.startsWith("84") && cleaned.length >= 10)
    return "0" + cleaned.slice(2);
  return cleaned;
}

function phoneToInternalEmail(raw: string): string {
  return `${normalizePhone(raw)}@${INTERNAL_DOMAIN}`;
}

const phoneSchema = z
  .string()
  .trim()
  .refine((v) => /^0\d{8,10}$/.test(normalizePhone(v)), {
    message: "Số điện thoại không hợp lệ"
  })
  .transform(normalizePhone);

const licenseClassSchema = z.enum(["B1", "B2", "C", "D"]);

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
    .optional();

const optionalExperienceYearsSchema = z
  .union([
    z.literal(""),
    z.null(),
    z.undefined(),
    z.coerce
      .number()
      .int("Số năm kinh nghiệm phải là số nguyên")
      .min(0, "Số năm kinh nghiệm không hợp lệ")
      .max(50, "Số năm kinh nghiệm tối đa 50 năm")
  ])
  .transform((v) => (v === "" || v === undefined ? null : v))
  .optional();

const createDriverBodySchema = z.object({
  fullName: z.string().trim().min(2, "Vui lòng nhập họ tên tài xế"),
  phone: phoneSchema,
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự"),
  licenseClass: licenseClassSchema,
  licenseNumber: optionalTrimmedString(30),
  experienceYears: optionalExperienceYearsSchema,
  homeArea: optionalTrimmedString(120)
});

const updateDriverBodySchema = z.object({
  id: z.string().trim().uuid("ID tài xế không hợp lệ"),
  fullName: z.string().trim().min(2).optional(),
  phone: phoneSchema.optional(),
  licenseClass: licenseClassSchema.optional(),
  licenseNumber: optionalTrimmedString(30),
  experienceYears: optionalExperienceYearsSchema,
  homeArea: optionalTrimmedString(120),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6, "Mật khẩu mới tối thiểu 6 ký tự").optional()
});

/** Ban duration applied to deactivated driver accounts (~100 years). */
export const DEACTIVATED_BAN_DURATION = "876000h";

export interface AdminAuthUserUpdates {
  email?: string;
  password?: string;
  ban_duration?: string;
}

export interface AdminSupabaseLike {
  auth: {
    getUser: (token: string) => Promise<{
      data: { user: { id: string } | null };
      error: { message: string } | null;
    }>;
    admin: {
      createUser: (args: {
        email: string;
        password: string;
        email_confirm: boolean;
      }) => Promise<{
        data: { user: { id: string } | null };
        error: { message: string } | null;
      }>;
      updateUserById: (
        id: string,
        attrs: AdminAuthUserUpdates
      ) => Promise<{ error: { message: string } | null }>;
      deleteUser: (id: string) => Promise<unknown>;
    };
  };
  getProfileById: (
    id: string
  ) => Promise<{
    id: string;
    role: string;
    is_active: boolean;
  } | null>;
  insertDriverProfile: (row: Record<string, unknown>) => Promise<{
    data: Record<string, unknown> | null;
    error: { message: string } | null;
  }>;
  updateDriverProfile: (
    id: string,
    updates: Record<string, unknown>
  ) => Promise<{
    data: Record<string, unknown> | null;
    error: { message: string } | null;
  }>;
}

export interface HandlerRequest {
  method: string;
  authorization?: string;
  body: unknown;
}

export interface HandlerResponse {
  status: number;
  body: Record<string, unknown>;
}

export async function handleAdminDriversRequest(
  req: HandlerRequest,
  client: AdminSupabaseLike
): Promise<HandlerResponse> {
  if (req.method !== "POST" && req.method !== "PATCH") {
    return { status: 405, body: { error: "Method Not Allowed" } };
  }

  const header = req.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    return { status: 401, body: { error: "Thiếu token xác thực." } };
  }

  const { data: userData, error: authErr } = await client.auth.getUser(token);
  if (authErr || !userData.user) {
    return { status: 401, body: { error: "Phiên đăng nhập không hợp lệ." } };
  }

  const caller = await client.getProfileById(userData.user.id);
  if (
    !caller ||
    !caller.is_active ||
    (caller.role !== "ADMIN" && caller.role !== "DISPATCHER")
  ) {
    return {
      status: 403,
      body: { error: "Chỉ Quản trị viên / Điều phối viên mới có quyền này." }
    };
  }

  if (req.method === "POST") {
    const parsed = createDriverBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return {
        status: 400,
        body: {
          error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ."
        }
      };
    }

    const d = parsed.data;
    const email = phoneToInternalEmail(d.phone);
    const { data: createdAuth, error: createAuthErr } =
      await client.auth.admin.createUser({
        email,
        password: d.password,
        email_confirm: true
      });

    if (createAuthErr || !createdAuth.user) {
      return {
        status: 409,
        body: {
          error: "Không thể tạo tài khoản tài xế."
        }
      };
    }

    const { data: profile, error: profileErr } =
      await client.insertDriverProfile({
        id: createdAuth.user.id,
        phone: d.phone,
        full_name: d.fullName,
        role: "DRIVER",
        is_active: true,
        license_class: d.licenseClass,
        license_number: d.licenseNumber ?? null,
        experience_years: d.experienceYears ?? null,
        home_area: d.homeArea ?? null,
        driver_status: "AVAILABLE"
      });

    if (profileErr || !profile) {
      await client.auth.admin.deleteUser(createdAuth.user.id);
      return {
        status: 400,
        body: {
          error: "Không thể lưu hồ sơ tài xế."
        }
      };
    }

    return { status: 201, body: { driver: profile } };
  }

  // PATCH
  const rawBody = (req.body && typeof req.body === "object"
    ? (req.body as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const parsed = updateDriverBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error:
          parsed.error.issues[0]?.message || "Dữ liệu cập nhật không hợp lệ."
      }
    };
  }

  const d = parsed.data;

  // Target must be an existing DRIVER profile BEFORE any auth.admin mutation:
  // blocks password/email reset of ADMIN / DISPATCHER accounts via this endpoint.
  const target = await client.getProfileById(d.id);
  if (!target || target.role !== "DRIVER") {
    return { status: 404, body: { error: "Không tìm thấy tài xế." } };
  }

  // Revoke database access before banning the auth account. Existing access
  // tokens may still be valid until expiration, even after a successful ban.
  if (d.isActive === false) {
    const { data, error } = await client.updateDriverProfile(d.id, { is_active: false });
    if (error || !data) {
      return { status: 400, body: { error: "Không thể khóa hồ sơ tài xế." } };
    }
  }

  const authUpdates: AdminAuthUserUpdates = {};
  if (d.phone) authUpdates.email = phoneToInternalEmail(d.phone);
  if (d.newPassword) authUpdates.password = d.newPassword;
  if (d.isActive !== undefined) {
    // Deactivation also bans the auth user so refresh tokens / new logins stop working.
    authUpdates.ban_duration = d.isActive ? "none" : DEACTIVATED_BAN_DURATION;
  }

  if (Object.keys(authUpdates).length > 0) {
    const { error: authUpdateErr } = await client.auth.admin.updateUserById(
      d.id,
      authUpdates
    );
    if (authUpdateErr) {
      return {
        status: 400,
        body: { error: "Không thể cập nhật tài khoản đăng nhập của tài xế." }
      };
    }
  }

  const profileUpdates: Record<string, unknown> = {};
  if (d.fullName !== undefined) profileUpdates.full_name = d.fullName;
  if (d.phone !== undefined) profileUpdates.phone = d.phone;
  if (d.licenseClass !== undefined)
    profileUpdates.license_class = d.licenseClass;
  if ("licenseNumber" in rawBody)
    profileUpdates.license_number = d.licenseNumber;
  if ("experienceYears" in rawBody)
    profileUpdates.experience_years = d.experienceYears;
  if ("homeArea" in rawBody) profileUpdates.home_area = d.homeArea;
  if (d.isActive === true) profileUpdates.is_active = true;

  const { data: updated, error: updateErr } = await client.updateDriverProfile(
    d.id,
    profileUpdates
  );

  if (updateErr || !updated) {
    return {
      status: 400,
      body: {
        error: "Không thể cập nhật hồ sơ tài xế."
      }
    };
  }

  return { status: 200, body: { driver: updated } };
}
