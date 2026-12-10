import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { phoneToInternalEmail } from "../packages/shared/src/phone-auth";
import type { LicenseClass, ServiceType, TransmissionType } from "../packages/shared/src/types";

for (const envFile of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), envFile);
  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

const supabaseUrl =
  process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Thiếu VITE_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong môi trường (.env.local / .env)."
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

interface SeedAccount {
  phone: string;
  password: string;
  fullName: string;
  role: "ADMIN" | "DRIVER";
  licenseClass?: LicenseClass;
  licenseNumber?: string;
  experienceYears?: number;
  homeArea?: string;
  driverStatus?: "AVAILABLE" | "ON_TRIP" | "OFFLINE";
}

const SEED_ACCOUNTS: SeedAccount[] = [
  {
    phone: "0900000001",
    password: "123456",
    fullName: "Nguyễn Minh Điều Phối",
    role: "ADMIN"
  },
  {
    phone: "0900000011",
    password: "123456",
    fullName: "Trần Văn Hùng",
    role: "DRIVER",
    licenseClass: "B2",
    licenseNumber: "790192004512",
    experienceYears: 6,
    homeArea: "Quận 1, Bình Thạnh",
    driverStatus: "AVAILABLE"
  },
  {
    phone: "0900000012",
    password: "123456",
    fullName: "Lê Quốc Bảo",
    role: "DRIVER",
    licenseClass: "B1",
    licenseNumber: "790195008821",
    experienceYears: 4,
    homeArea: "Quận 7, Nhà Bè",
    driverStatus: "ON_TRIP"
  },
  {
    phone: "0900000013",
    password: "123456",
    fullName: "Phạm Hoàng Nam",
    role: "DRIVER",
    licenseClass: "D",
    licenseNumber: "790188001199",
    experienceYears: 10,
    homeArea: "Tân Bình, Gò Vấp",
    driverStatus: "OFFLINE"
  }
];

const SEED_ROUTES: Array<{
  name: string;
  service_type: ServiceType;
  pickup_default: string;
  dropoff_default: string;
  vehicle_type: "SEDAN_4" | "SUV_7" | "VAN_16";
  transmission: TransmissionType;
  default_fare: number;
}> = [
  {
    name: "Lái hộ sau tiệc nội thành (dưới 10km • AT)",
    service_type: "AFTER_PARTY",
    pickup_default: "Nhà hàng / Quán ăn khu vực Quận 1, Quận 3",
    dropoff_default: "Nhà riêng khách hàng (nội thành TP.HCM)",
    vehicle_type: "SEDAN_4",
    transmission: "AUTOMATIC",
    default_fare: 250000
  },
  {
    name: "Lái hộ sau tiệc liên quận (10–20km • AT)",
    service_type: "AFTER_PARTY",
    pickup_default: "Khu vực Quận 1 / Bình Thạnh / Thảo Điền",
    dropoff_default: "Quận 7 / Thủ Đức / Nhà Bè",
    vehicle_type: "SUV_7",
    transmission: "AUTOMATIC",
    default_fare: 350000
  },
  {
    name: "Lái hộ ra Sân bay TSN + Đưa xe về nhà",
    service_type: "CITY_TRIP",
    pickup_default: "Nhà riêng khách hàng (nội thành TP.HCM)",
    dropoff_default: "Sân bay TSN → Đưa xe về lại nhà khách",
    vehicle_type: "SEDAN_4",
    transmission: "AUTOMATIC",
    default_fare: 320000
  },
  {
    name: "Lái hộ đi Vũng Tàu 1 chiều (xe khách số sàn)",
    service_type: "LONG_DISTANCE",
    pickup_default: "TP. Hồ Chí Minh",
    dropoff_default: "Bãi Sau, TP. Vũng Tàu",
    vehicle_type: "SUV_7",
    transmission: "MANUAL",
    default_fare: 850000
  },
  {
    name: "Lái hộ đi Bình Dương / Biên Hòa (trong ngày)",
    service_type: "LONG_DISTANCE",
    pickup_default: "TP. Hồ Chí Minh",
    dropoff_default: "TP. Thủ Dầu Một, Bình Dương",
    vehicle_type: "SEDAN_4",
    transmission: "AUTOMATIC",
    default_fare: 450000
  },
  {
    name: "Giao nhận xe đi bảo dưỡng / đăng kiểm hộ",
    service_type: "CAR_DELIVERY",
    pickup_default: "Nhà / Văn phòng khách hàng",
    dropoff_default: "Hãng xe / Trung tâm bảo dưỡng nội thành",
    vehicle_type: "SEDAN_4",
    transmission: "AUTOMATIC",
    default_fare: 220000
  }
];

async function upsertUser(acc: SeedAccount): Promise<string> {
  const email = phoneToInternalEmail(acc.phone);
  const { data: existingList } = await supabase.auth.admin.listUsers();
  const existing = existingList?.users.find((u) => u.email === email);

  let userId: string;
  if (existing) {
    userId = existing.id;
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: acc.password,
      email_confirm: true
    });
    if (error || !data.user) {
      throw new Error(`Không thể tạo user ${acc.phone}: ${error?.message}`);
    }
    userId = data.user.id;
  }

  const { error: profileError } = await supabase.from("profiles").upsert({
    id: userId,
    phone: acc.phone,
    full_name: acc.fullName,
    role: acc.role,
    is_active: true,
    license_class: acc.licenseClass ?? null,
    license_number: acc.licenseNumber ?? null,
    experience_years: acc.experienceYears ?? null,
    home_area: acc.homeArea ?? null,
    driver_status: acc.driverStatus ?? "OFFLINE"
  });

  if (profileError) {
    throw new Error(`Lỗi upsert profile ${acc.phone}: ${profileError.message}`);
  }
  return userId;
}

async function main() {
  console.log("Bắt đầu seed dữ liệu mẫu Lái xe hộ lên Supabase...");

  const userIds: Record<string, string> = {};
  for (const acc of SEED_ACCOUNTS) {
    userIds[acc.phone] = await upsertUser(acc);
    console.log(`✓ Tài khoản ${acc.role}: ${acc.fullName} (${acc.phone})`);
  }

  const { data: existingRoutes } = await supabase
    .from("route_presets")
    .select("id, name");

  const routeMap = new Map<string, string>();
  for (const r of existingRoutes || []) routeMap.set(r.name, r.id);

  for (const route of SEED_ROUTES) {
    if (!routeMap.has(route.name)) {
      const { data, error } = await supabase
        .from("route_presets")
        .insert(route)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      routeMap.set(route.name, data.id);
      console.log(`✓ Gói & tuyến lái hộ: ${route.name}`);
    }
  }

  const { count: rideCount } = await supabase
    .from("rides")
    .select("*", { count: "exact", head: true });

  if ((rideCount ?? 0) > 0) {
    console.log(`Đã có ${rideCount} cuốc trong DB, bỏ qua seed cuốc mẫu.`);
    return;
  }

  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const adminId = userIds["0900000001"];
  const driver1Id = userIds["0900000011"];
  const driver2Id = userIds["0900000012"];

  const sampleRides = [
    {
      code: "BC-DEMO-001",
      status: "OPEN",
      dispatch_mode: "POOL",
      service_type: "AFTER_PARTY",
      is_scheduled: false,
      scheduled_at: null,
      customer_name: "Anh Hoàng Minh",
      customer_phone: "0912345678",
      pickup_address: "Nhà hàng Hải Sản Phố, 25 Nguyễn Huệ, Quận 1",
      dropoff_address: "Chung cư Masteri Thảo Điền, TP. Thủ Đức",
      note: "Khách đã uống rượu bia, xe đậu hầm B1, cần lái êm về tận hầm nhà",
      vehicle_type: "SEDAN_4",
      transmission: "AUTOMATIC",
      customer_vehicle_model: "Mercedes C300 (Trắng)",
      customer_license_plate: "51K-888.68",
      fare_amount: 280000,
      payment_method: "CASH",
      created_by: adminId,
      driver_id: null
    },
    {
      code: "BC-DEMO-002",
      status: "OPEN",
      dispatch_mode: "POOL",
      service_type: "LONG_DISTANCE",
      is_scheduled: true,
      scheduled_at: new Date(now + 4 * hour).toISOString(),
      customer_name: "Anh Minh Quân",
      customer_phone: "0938112233",
      pickup_address: "Vinhomes Central Park, Bình Thạnh",
      dropoff_address: "Bãi Sau, TP. Vũng Tàu",
      note: "Xe khách số sàn, gia đình 5 người đi nghỉ cuối tuần (yêu cầu bằng B2+)",
      vehicle_type: "SUV_7",
      transmission: "MANUAL",
      customer_vehicle_model: "Toyota Fortuner (Đen)",
      customer_license_plate: "51G-456.78",
      fare_amount: 850000,
      payment_method: "BANK_TRANSFER",
      created_by: adminId,
      driver_id: null
    },
    {
      code: "BC-DEMO-003",
      status: "ASSIGNED",
      dispatch_mode: "DIRECT",
      service_type: "CITY_TRIP",
      is_scheduled: true,
      scheduled_at: new Date(now + 2 * hour).toISOString(),
      customer_name: "Chị Bích Thủy",
      customer_phone: "0908776655",
      pickup_address: "141 Nguyễn Huệ, Quận 1",
      dropoff_address: "Sân bay TSN → Đưa xe về nhà tại Phú Mỹ Hưng, Q7",
      note: "Đưa khách ra ga Quốc nội rồi lái xe khách về đậu tại hầm B2 tòa nhà",
      vehicle_type: "SEDAN_4",
      transmission: "AUTOMATIC",
      customer_vehicle_model: "Mazda CX-5 (Đỏ)",
      customer_license_plate: "51H-224.68",
      fare_amount: 350000,
      payment_method: "COMPANY_ACCOUNT",
      created_by: adminId,
      driver_id: driver1Id,
      assigned_at: new Date(now - 0.5 * hour).toISOString()
    },
    {
      code: "BC-DEMO-004",
      status: "IN_PROGRESS",
      dispatch_mode: "DIRECT",
      service_type: "AFTER_PARTY",
      is_scheduled: false,
      scheduled_at: null,
      customer_name: "Anh Quốc Khánh",
      customer_phone: "0977889900",
      pickup_address: "Bitexco Tower, Quận 1",
      dropoff_address: "Khu dân cư Him Lam, Quận 7",
      note: "Khách tiếp khách đối tác, cần hóa đơn công ty",
      vehicle_type: "SUV_7",
      transmission: "AUTOMATIC",
      customer_vehicle_model: "VinFast VF8 (Xám)",
      customer_license_plate: "51K-701.29",
      fare_amount: 320000,
      payment_method: "COMPANY_ACCOUNT",
      created_by: adminId,
      driver_id: driver2Id,
      assigned_at: new Date(now - 1 * hour).toISOString(),
      en_route_at: new Date(now - 0.8 * hour).toISOString(),
      started_at: new Date(now - 0.4 * hour).toISOString(),
      vehicle_condition_note:
        "Xe nguyên vẹn, pin 78%, đã chụp ảnh 4 góc xe trước khi chạy"
    },
    {
      code: "BC-DEMO-005",
      status: "COMPLETED",
      dispatch_mode: "POOL",
      service_type: "CAR_DELIVERY",
      is_scheduled: false,
      scheduled_at: null,
      customer_name: "Chị Thu Hà",
      customer_phone: "0918998877",
      pickup_address: "180 Pasteur, Quận 3",
      dropoff_address: "Toyota Hiroshima Tân Cảng, Bình Thạnh",
      note: "Giao xe đi bảo dưỡng định kỳ mốc 20.000km",
      vehicle_type: "SEDAN_4",
      transmission: "AUTOMATIC",
      customer_vehicle_model: "Toyota Camry (Đen)",
      customer_license_plate: "51G-909.15",
      fare_amount: 220000,
      payment_method: "CASH",
      created_by: adminId,
      driver_id: driver1Id,
      assigned_at: new Date(now - 4 * hour).toISOString(),
      en_route_at: new Date(now - 3.8 * hour).toISOString(),
      started_at: new Date(now - 3.5 * hour).toISOString(),
      completed_at: new Date(now - 3 * hour).toISOString(),
      vehicle_condition_note: "Xe không trầy xước, đã nhận chìa khóa và sổ bảo dưỡng",
      driver_note: "Đã bàn giao xe cho cố vấn dịch vụ và thu đủ tiền mặt"
    },
    {
      code: "BC-DEMO-006",
      status: "CANCELLED",
      dispatch_mode: "POOL",
      service_type: "AFTER_PARTY",
      is_scheduled: false,
      scheduled_at: null,
      customer_name: "Anh Tuấn Kiệt",
      customer_phone: "0945667788",
      pickup_address: "Crescent Mall, Quận 7",
      dropoff_address: "Chung cư Sunrise City, Quận 7",
      note: null,
      vehicle_type: "SEDAN_4",
      transmission: "AUTOMATIC",
      customer_vehicle_model: "Hyundai Santa Fe (Bạc)",
      customer_license_plate: "51H-612.90",
      fare_amount: 250000,
      payment_method: "CASH",
      created_by: adminId,
      driver_id: null,
      cancelled_at: new Date(now - 2 * hour).toISOString(),
      cancel_reason: "Người nhà khách đã tới lái xe về hộ"
    }
  ];

  for (const ride of sampleRides) {
    const { data, error } = await supabase
      .from("rides")
      .insert(ride)
      .select("id, status, code")
      .single();
    if (error) throw new Error(error.message);

    await supabase.from("ride_events").insert({
      ride_id: data.id,
      actor_id: adminId,
      action: "CREATED",
      from_status: null,
      to_status: data.status,
      note: "Dữ liệu cuốc lái hộ mẫu khởi tạo"
    });
    console.log(`✓ Cuốc lái hộ mẫu: ${data.code} (${data.status})`);
  }

  console.log("Hoàn tất seed dữ liệu mẫu Lái xe hộ!");
}

main().catch((err) => {
  console.error("Seed thất bại:", err);
  process.exit(1);
});
