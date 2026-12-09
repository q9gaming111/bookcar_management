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

const vehicleTypeSchema = z.enum(["SEDAN_4", "SUV_7", "VAN_16"]);

const createDriverBodySchema = z.object({
  fullName: z.string().trim().min(2, "Vui lòng nhập họ tên tài xế"),
  phone: phoneSchema,
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự"),
  vehicleType: vehicleTypeSchema,
  vehicleModel: z.string().trim().min(2, "Vui lòng nhập dòng xe"),
  licensePlate: z
    .string()
    .trim()
    .min(5, "Biển số xe không hợp lệ")
    .transform((v) => v.toUpperCase())
});

const updateDriverBodySchema = z.object({
  id: z.string().min(1, "Thiếu ID tài xế"),
  fullName: z.string().trim().min(2).optional(),
  phone: phoneSchema.optional(),
  vehicleType: vehicleTypeSchema.optional(),
  vehicleModel: z.string().trim().min(2).optional(),
  licensePlate: z
    .string()
    .trim()
    .min(5)
    .transform((v) => v.toUpperCase())
    .optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6, "Mật khẩu mới tối thiểu 6 ký tự").optional()
});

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
        attrs: { email?: string; password?: string }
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
          error: createAuthErr?.message || "Không thể tạo tài khoản tài xế."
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
        vehicle_type: d.vehicleType,
        vehicle_model: d.vehicleModel,
        license_plate: d.licensePlate,
        driver_status: "AVAILABLE"
      });

    if (profileErr || !profile) {
      await client.auth.admin.deleteUser(createdAuth.user.id);
      return {
        status: 400,
        body: {
          error: profileErr?.message || "Không thể lưu hồ sơ tài xế."
        }
      };
    }

    return { status: 201, body: { driver: profile } };
  }

  // PATCH
  const parsed = updateDriverBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật không hợp lệ."
      }
    };
  }

  const d = parsed.data;
  const authUpdates: { email?: string; password?: string } = {};
  if (d.phone) authUpdates.email = phoneToInternalEmail(d.phone);
  if (d.newPassword) authUpdates.password = d.newPassword;

  if (Object.keys(authUpdates).length > 0) {
    const { error: authUpdateErr } = await client.auth.admin.updateUserById(
      d.id,
      authUpdates
    );
    if (authUpdateErr) {
      return {
        status: 400,
        body: { error: authUpdateErr.message }
      };
    }
  }

  const profileUpdates: Record<string, unknown> = {};
  if (d.fullName !== undefined) profileUpdates.full_name = d.fullName;
  if (d.phone !== undefined) profileUpdates.phone = d.phone;
  if (d.vehicleType !== undefined) profileUpdates.vehicle_type = d.vehicleType;
  if (d.vehicleModel !== undefined)
    profileUpdates.vehicle_model = d.vehicleModel;
  if (d.licensePlate !== undefined)
    profileUpdates.license_plate = d.licensePlate;
  if (d.isActive !== undefined) profileUpdates.is_active = d.isActive;

  const { data: updated, error: updateErr } = await client.updateDriverProfile(
    d.id,
    profileUpdates
  );

  if (updateErr || !updated) {
    return {
      status: 400,
      body: { error: updateErr?.message || "Không thể cập nhật hồ sơ tài xế." }
    };
  }

  return { status: 200, body: { driver: updated } };
}
