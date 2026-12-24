import { z } from "zod";
import { isValidVietnamPhone, normalizePhone } from "./phone-auth";

export const vehicleTypeSchema = z.enum(["SEDAN_4", "SUV_7", "VAN_16"]);
export const transmissionSchema = z.enum(["AUTOMATIC", "MANUAL"]);
export const licenseClassSchema = z.enum(["B1", "B2", "C", "D"]);
export const serviceTypeSchema = z.enum([
  "AFTER_PARTY",
  "CITY_TRIP",
  "LONG_DISTANCE",
  "CAR_DELIVERY"
]);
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

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
    .optional();

const optionalLicensePlateSchema = z
  .string()
  .trim()
  .max(20, "Biển số xe khách tối đa 20 ký tự")
  .optional()
  .nullable()
  .refine((v) => !v || v.length === 0 || v.length >= 4, {
    message: "Biển số xe khách tối thiểu 4 ký tự (VD: 51K-888.68)"
  })
  .transform((v) => (v && v.length > 0 ? v.toUpperCase() : null))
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

const CCCD_URL_MAX_LENGTH = 2048;

function isHttpUrl(value: string): boolean {
  // new URL() accepts "http:host", which the profiles.cccd_url CHECK rejects.
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

const optionalCccdUrlSchema = z
  .string("Link CCCD không hợp lệ (chỉ chấp nhận http:// hoặc https://)")
  .trim()
  .max(CCCD_URL_MAX_LENGTH, `Link CCCD tối đa ${CCCD_URL_MAX_LENGTH} ký tự`)
  .refine((v) => v.length === 0 || isHttpUrl(v), {
    message: "Link CCCD không hợp lệ (chỉ chấp nhận http:// hoặc https://)"
  })
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null));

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
    serviceType: serviceTypeSchema.default("AFTER_PARTY"),
    customerName: z.string().trim().min(2, "Vui lòng nhập tên khách hàng"),
    customerPhone: phoneSchema,
    pickupAddress: z.string().trim().min(3, "Vui lòng nhập điểm nhận xe khách"),
    dropoffAddress: z.string().trim().min(3, "Vui lòng nhập điểm trả xe / điểm đến"),
    note: z.string().trim().max(500).optional().nullable(),
    vehicleType: vehicleTypeSchema,
    transmission: transmissionSchema.default("AUTOMATIC"),
    customerVehicleModel: optionalTrimmedString(100),
    customerLicensePlate: optionalLicensePlateSchema,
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
        message: "Vui lòng chọn ngày giờ nhận xe cho cuốc đặt trước"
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
  serviceType: serviceTypeSchema.optional(),
  customerName: z.string().trim().min(2, "Tên khách quá ngắn").optional(),
  customerPhone: phoneSchema.optional(),
  pickupAddress: z.string().trim().min(3, "Điểm nhận xe quá ngắn").optional(),
  dropoffAddress: z.string().trim().min(3, "Điểm trả xe quá ngắn").optional(),
  note: z.string().trim().max(500).optional().nullable(),
  vehicleType: vehicleTypeSchema.optional(),
  transmission: transmissionSchema.optional(),
  customerVehicleModel: optionalTrimmedString(100),
  customerLicensePlate: optionalLicensePlateSchema,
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
  licenseClass: licenseClassSchema,
  licenseNumber: optionalTrimmedString(30),
  experienceYears: optionalExperienceYearsSchema,
  homeArea: optionalTrimmedString(120),
  cccdUrl: optionalCccdUrlSchema
});

export const updateDriverSchema = z.object({
  fullName: z.string().trim().min(2).optional(),
  phone: phoneSchema.optional(),
  licenseClass: licenseClassSchema.optional(),
  licenseNumber: optionalTrimmedString(30),
  experienceYears: optionalExperienceYearsSchema,
  homeArea: optionalTrimmedString(120),
  cccdUrl: optionalCccdUrlSchema,
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6, "Mật khẩu mới tối thiểu 6 ký tự").optional()
});

export const routePresetSchema = z.object({
  name: z.string().trim().min(3, "Vui lòng nhập tên gói / tuyến"),
  serviceType: serviceTypeSchema.default("AFTER_PARTY"),
  pickupDefault: z.string().trim().min(2, "Vui lòng nhập điểm nhận xe mặc định"),
  dropoffDefault: z.string().trim().min(2, "Vui lòng nhập điểm trả xe mặc định"),
  vehicleType: vehicleTypeSchema,
  transmission: transmissionSchema.default("AUTOMATIC"),
  defaultFare: z.coerce
    .number()
    .int("Giá cước phải là số nguyên")
    .min(0, "Giá cước không hợp lệ"),
  isActive: z.boolean().optional()
});
