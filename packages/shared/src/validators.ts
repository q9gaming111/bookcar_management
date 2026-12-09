import { z } from "zod";
import { isValidVietnamPhone, normalizePhone } from "./phone-auth";

export const vehicleTypeSchema = z.enum(["SEDAN_4", "SUV_7", "VAN_16"]);
export const paymentMethodSchema = z.enum([
  "CASH",
  "BANK_TRANSFER",
  "COMPANY_ACCOUNT"
]);
export const dispatchModeSchema = z.enum(["POOL", "DIRECT"]);
export const driverStatusToggleSchema = z.enum(["AVAILABLE", "OFFLINE"]);

const phoneSchema = z
  .string()
  .trim()
  .refine(isValidVietnamPhone, {
    message: "Số điện thoại không hợp lệ (VD: 0901234567)"
  })
  .transform(normalizePhone);

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự")
});

export const changePasswordSchema = z
  .object({
    newPassword: z.string().min(6, "Mật khẩu mới tối thiểu 6 ký tự"),
    confirmPassword: z.string().min(6, "Vui lòng xác nhận mật khẩu mới")
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu xác nhận không khớp"
  });

export const createRideSchema = z
  .object({
    customerName: z.string().trim().min(2, "Vui lòng nhập tên khách hàng"),
    customerPhone: phoneSchema,
    pickupAddress: z.string().trim().min(3, "Vui lòng nhập điểm đón"),
    dropoffAddress: z.string().trim().min(3, "Vui lòng nhập điểm trả"),
    note: z.string().trim().max(500).optional().nullable(),
    vehicleType: vehicleTypeSchema,
    fareAmount: z.coerce
      .number()
      .int("Giá cước phải là số nguyên")
      .min(0, "Giá cước không hợp lệ"),
    paymentMethod: paymentMethodSchema.default("CASH"),
    isScheduled: z.boolean().default(false),
    scheduledAt: z.string().optional().nullable(),
    dispatchMode: dispatchModeSchema.default("POOL"),
    driverId: z.string().optional().nullable(),
    routePresetId: z.string().optional().nullable()
  })
  .superRefine((data, ctx) => {
    if (data.isScheduled && !data.scheduledAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["scheduledAt"],
        message: "Vui lòng chọn ngày giờ đón cho cuốc đặt trước"
      });
    }
    if (data.dispatchMode === "DIRECT" && !data.driverId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["driverId"],
        message: "Vui lòng chọn tài xế khi gán đích danh"
      });
    }
  });

export const updateRideSchema = z.object({
  customerName: z.string().trim().min(2, "Tên khách quá ngắn").optional(),
  customerPhone: phoneSchema.optional(),
  pickupAddress: z.string().trim().min(3, "Điểm đón quá ngắn").optional(),
  dropoffAddress: z.string().trim().min(3, "Điểm trả quá ngắn").optional(),
  note: z.string().trim().max(500).optional().nullable(),
  vehicleType: vehicleTypeSchema.optional(),
  fareAmount: z.coerce.number().int().min(0).optional(),
  paymentMethod: paymentMethodSchema.optional(),
  isScheduled: z.boolean().optional(),
  scheduledAt: z.string().optional().nullable(),
  routePresetId: z.string().optional().nullable()
});

export const releaseRideSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Vui lòng nhập lý do nhả cuốc (tối thiểu 3 ký tự)")
    .max(300)
});

export const cancelRideSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Vui lòng nhập lý do hủy cuốc (tối thiểu 3 ký tự)")
    .max(300)
});

export const createDriverSchema = z.object({
  fullName: z.string().trim().min(2, "Vui lòng nhập họ tên tài xế"),
  phone: phoneSchema,
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự"),
  vehicleType: vehicleTypeSchema,
  vehicleModel: z.string().trim().min(2, "Vui lòng nhập dòng xe"),
  licensePlate: z
    .string()
    .trim()
    .min(5, "Vui lòng nhập biển số xe hợp lệ")
    .transform((v) => v.toUpperCase())
});

export const updateDriverSchema = z.object({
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

export const routePresetSchema = z.object({
  name: z.string().trim().min(3, "Vui lòng nhập tên tuyến"),
  pickupDefault: z.string().trim().min(2, "Vui lòng nhập điểm đón mặc định"),
  dropoffDefault: z.string().trim().min(2, "Vui lòng nhập điểm trả mặc định"),
  vehicleType: vehicleTypeSchema,
  defaultFare: z.coerce
    .number()
    .int("Giá cước phải là số nguyên")
    .min(0, "Giá cước không hợp lệ"),
  isActive: z.boolean().optional()
});
