import { createClient } from "@supabase/supabase-js";
import { phoneToInternalEmail } from "../packages/shared/src/phone-auth";

const supabaseUrl =
  process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Thiếu VITE_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong môi trường (.env)."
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
  vehicleType?: "SEDAN_4" | "SUV_7" | "VAN_16";
  vehicleModel?: string;
  licensePlate?: string;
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
    vehicleType: "SEDAN_4",
    vehicleModel: "Toyota Vios 2023",
    licensePlate: "51K-123.45",
    driverStatus: "AVAILABLE"
  },
  {
    phone: "0900000012",
    password: "123456",
    fullName: "Lê Quốc Bảo",
    role: "DRIVER",
    vehicleType: "SUV_7",
    vehicleModel: "Mitsubishi Xpander",
    licensePlate: "51G-678.90",
    driverStatus: "ON_TRIP"
  },
  {
    phone: "0900000013",
    password: "123456",
    fullName: "Phạm Hoàng Nam",
    role: "DRIVER",
    vehicleType: "VAN_16",
    vehicleModel: "Ford Transit",
    licensePlate: "51B-456.78",
    driverStatus: "OFFLINE"
  }
];

const SEED_ROUTES = [
  {
    name: "Nội thành Q1 → Sân bay Tân Sơn Nhất (4 chỗ)",
    pickup_default: "Quận 1, TP.HCM",
    dropoff_default: "Sân bay Tân Sơn Nhất (Ga Quốc nội)",
    vehicle_type: "SEDAN_4",
    default_fare: 250000
  },
  {
    name: "Nội thành Q1 → Sân bay Tân Sơn Nhất (7 chỗ)",
    pickup_default: "Quận 1, TP.HCM",
    dropoff_default: "Sân bay Tân Sơn Nhất (Ga Quốc tế)",
    vehicle_type: "SUV_7",
    default_fare: 320000
  },
  {
    name: "Sân bay Tân Sơn Nhất → Trung tâm Quận 1",
    pickup_default: "Cột 10, Ga đến Quốc nội - Sân bay TSN",
    dropoff_default: "Trung tâm Quận 1, TP.HCM",
    vehicle_type: "SEDAN_4",
    default_fare: 280000
  },
  {
    name: "TP.HCM → Vũng Tàu 1 chiều (7 chỗ)",
    pickup_default: "TP. Hồ Chí Minh",
    dropoff_default: "Bãi Sau, TP. Vũng Tàu",
    vehicle_type: "SUV_7",
    default_fare: 1200000
  },
  {
    name: "TP.HCM → Bình Dương / Biên Hòa (4 chỗ)",
    pickup_default: "TP. Hồ Chí Minh",
    dropoff_default: "TP. Thủ Dầu Một, Bình Dương",
    vehicle_type: "SEDAN_4",
    default_fare: 450000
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
    vehicle_type: acc.vehicleType ?? null,
    vehicle_model: acc.vehicleModel ?? null,
    license_plate: acc.licensePlate ?? null,
    driver_status: acc.driverStatus ?? "OFFLINE"
  });

  if (profileError) {
    throw new Error(`Lỗi upsert profile ${acc.phone}: ${profileError.message}`);
  }
  return userId;
}

async function main() {
  console.log("Bắt đầu seed dữ liệu mẫu lên Supabase...");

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
      console.log(`✓ Tuyến cố định: ${route.name}`);
    }
  }

  const { count: rideCount } = await supabase
    .from("rides")
    .select("*", { count: "exact", head: true });

  if ((rideCount ?? 0) > 0) {
    console.log(`Đã có ${rideCount} cuốc xe trong DB, bỏ qua seed cuốc mẫu.`);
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
      is_scheduled: false,
      scheduled_at: null,
      customer_name: "Chị Lan Anh",
      customer_phone: "0912345678",
      pickup_address: "25 Nguyễn Huệ, Phường Bến Nghé, Quận 1",
      dropoff_address: "Sân bay Tân Sơn Nhất - Ga Quốc nội",
      note: "Khách mang 2 vali lớn, đón ngay sảnh chính",
      vehicle_type: "SEDAN_4",
      fare_amount: 250000,
      payment_method: "CASH",
      created_by: adminId,
      driver_id: null
    },
    {
      code: "BC-DEMO-002",
      status: "OPEN",
      dispatch_mode: "POOL",
      is_scheduled: true,
      scheduled_at: new Date(now + 4 * hour).toISOString(),
      customer_name: "Anh Minh Quân",
      customer_phone: "0938112233",
      pickup_address: "Vinhomes Central Park, Bình Thạnh",
      dropoff_address: "Bãi Sau, TP. Vũng Tàu",
      note: "Gia đình 5 người, đi 1 chiều",
      vehicle_type: "SUV_7",
      fare_amount: 1200000,
      payment_method: "BANK_TRANSFER",
      created_by: adminId,
      driver_id: null
    },
    {
      code: "BC-DEMO-003",
      status: "ASSIGNED",
      dispatch_mode: "DIRECT",
      is_scheduled: true,
      scheduled_at: new Date(now + 2 * hour).toISOString(),
      customer_name: "Cô Bích Thủy",
      customer_phone: "0908776655",
      pickup_address: "Cột 10 Ga đến Quốc nội - Sân bay TSN",
      dropoff_address: "Khách sạn Rex, 141 Nguyễn Huệ, Quận 1",
      note: "Chuyến bay VN241 đáp lúc 13:30, cầm bảng tên",
      vehicle_type: "SEDAN_4",
      fare_amount: 280000,
      payment_method: "COMPANY_ACCOUNT",
      created_by: adminId,
      driver_id: driver1Id,
      assigned_at: new Date(now - 0.5 * hour).toISOString()
    },
    {
      code: "BC-DEMO-004",
      status: "IN_PROGRESS",
      dispatch_mode: "DIRECT",
      is_scheduled: false,
      scheduled_at: null,
      customer_name: "Anh Quốc Khánh",
      customer_phone: "0977889900",
      pickup_address: "Bitexco Tower, Quận 1",
      dropoff_address: "KCN VSIP 1, Thuận An, Bình Dương",
      note: "Khách doanh nghiệp xuất hóa đơn",
      vehicle_type: "SUV_7",
      fare_amount: 550000,
      payment_method: "COMPANY_ACCOUNT",
      created_by: adminId,
      driver_id: driver2Id,
      assigned_at: new Date(now - 1 * hour).toISOString(),
      en_route_at: new Date(now - 0.8 * hour).toISOString(),
      started_at: new Date(now - 0.4 * hour).toISOString()
    },
    {
      code: "BC-DEMO-005",
      status: "COMPLETED",
      dispatch_mode: "POOL",
      is_scheduled: false,
      scheduled_at: null,
      customer_name: "Chị Thu Hà",
      customer_phone: "0918998877",
      pickup_address: "180 Pasteur, Quận 3",
      dropoff_address: "Sân bay Tân Sơn Nhất",
      note: null,
      vehicle_type: "SEDAN_4",
      fare_amount: 250000,
      payment_method: "CASH",
      created_by: adminId,
      driver_id: driver1Id,
      assigned_at: new Date(now - 4 * hour).toISOString(),
      en_route_at: new Date(now - 3.8 * hour).toISOString(),
      started_at: new Date(now - 3.5 * hour).toISOString(),
      completed_at: new Date(now - 3 * hour).toISOString(),
      driver_note: "Đã thu đủ tiền mặt"
    },
    {
      code: "BC-DEMO-006",
      status: "CANCELLED",
      dispatch_mode: "POOL",
      is_scheduled: false,
      scheduled_at: null,
      customer_name: "Anh Tuấn Kiệt",
      customer_phone: "0945667788",
      pickup_address: "Crescent Mall, Quận 7",
      dropoff_address: "Sân bay Tân Sơn Nhất",
      note: null,
      vehicle_type: "SEDAN_4",
      fare_amount: 320000,
      payment_method: "CASH",
      created_by: adminId,
      driver_id: null,
      cancelled_at: new Date(now - 2 * hour).toISOString(),
      cancel_reason: "Khách hoãn chuyến bay sang ngày mai"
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
      note: "Dữ liệu cuốc mẫu khởi tạo"
    });
    console.log(`✓ Cuốc mẫu: ${data.code} (${data.status})`);
  }

  console.log("Hoàn tất seed dữ liệu mẫu!");
}

main().catch((err) => {
  console.error("Seed thất bại:", err);
  process.exit(1);
});
