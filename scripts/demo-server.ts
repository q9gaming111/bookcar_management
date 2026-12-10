import { randomUUID } from "node:crypto";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ACTIVE_EXECUTION_STATUSES,
  canDriverClaimRide,
  canDriverGoOffline,
  canDriverOperateVehicle,
  canDriverReleaseRide,
  canDriverStartPickup,
  canTransitionRideStatus,
  computeDriverStatusAfterRideChange,
  createDriverSchema,
  createRideSchema,
  normalizePhone,
  routePresetSchema,
  updateDriverSchema,
  updateRideSchema
} from "../packages/shared/src/index";
import type {
  DriverStatus,
  Profile,
  RealtimeChangeEvent,
  Ride,
  RideEvent,
  RideEventAction,
  RideStatus,
  RoutePreset
} from "../packages/shared/src/types";

interface StoredUser extends Profile {
  password: string;
}

interface StoredRide extends Omit<Ride, "driver" | "creator" | "routePreset" | "events"> {}

interface DemoStore {
  users: StoredUser[];
  routes: RoutePreset[];
  rides: StoredRide[];
  events: RideEvent[];
  tokens: Map<string, string>; // token -> userId
  rideSeq: number;
}

function createInitialStore(): DemoStore {
  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;
  const iso = (ms: number) => new Date(ms).toISOString();

  const users: StoredUser[] = [
    {
      id: "usr-admin-1",
      phone: "0900000001",
      password: "123456",
      fullName: "Nguyễn Minh Điều Phối",
      role: "ADMIN",
      isActive: true,
      licenseClass: null,
      licenseNumber: null,
      experienceYears: null,
      homeArea: null,
      driverStatus: "OFFLINE",
      createdAt: iso(now - 30 * 24 * hour),
      updatedAt: iso(now - hour)
    },
    {
      id: "usr-driver-1",
      phone: "0900000011",
      password: "123456",
      fullName: "Trần Văn Hùng",
      role: "DRIVER",
      isActive: true,
      licenseClass: "B2",
      licenseNumber: "790192004512",
      experienceYears: 6,
      homeArea: "Quận 1, Bình Thạnh",
      driverStatus: "AVAILABLE",
      createdAt: iso(now - 25 * 24 * hour),
      updatedAt: iso(now - hour)
    },
    {
      id: "usr-driver-2",
      phone: "0900000012",
      password: "123456",
      fullName: "Lê Quốc Bảo",
      role: "DRIVER",
      isActive: true,
      licenseClass: "B1",
      licenseNumber: "790195008821",
      experienceYears: 4,
      homeArea: "Quận 7, Nhà Bè",
      driverStatus: "ON_TRIP",
      createdAt: iso(now - 20 * 24 * hour),
      updatedAt: iso(now - 10 * min)
    },
    {
      id: "usr-driver-3",
      phone: "0900000013",
      password: "123456",
      fullName: "Phạm Hoàng Nam",
      role: "DRIVER",
      isActive: true,
      licenseClass: "D",
      licenseNumber: "790188001199",
      experienceYears: 10,
      homeArea: "Tân Bình, Gò Vấp",
      driverStatus: "OFFLINE",
      createdAt: iso(now - 15 * 24 * hour),
      updatedAt: iso(now - 2 * hour)
    }
  ];

  const routes: RoutePreset[] = [
    {
      id: "rt-1",
      name: "Lái hộ sau tiệc nội thành (dưới 10km • AT)",
      serviceType: "AFTER_PARTY",
      pickupDefault: "Nhà hàng / Quán ăn khu vực Quận 1, Quận 3",
      dropoffDefault: "Nhà riêng khách hàng (nội thành TP.HCM)",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      defaultFare: 250000,
      isActive: true,
      createdAt: iso(now - 10 * 24 * hour),
      updatedAt: iso(now - 10 * 24 * hour)
    },
    {
      id: "rt-2",
      name: "Lái hộ sau tiệc liên quận (10–20km • AT)",
      serviceType: "AFTER_PARTY",
      pickupDefault: "Khu vực Quận 1 / Bình Thạnh / Thảo Điền",
      dropoffDefault: "Quận 7 / Thủ Đức / Nhà Bè",
      vehicleType: "SUV_7",
      transmission: "AUTOMATIC",
      defaultFare: 350000,
      isActive: true,
      createdAt: iso(now - 10 * 24 * hour),
      updatedAt: iso(now - 10 * 24 * hour)
    },
    {
      id: "rt-3",
      name: "Lái hộ ra Sân bay TSN + Đưa xe về nhà",
      serviceType: "CITY_TRIP",
      pickupDefault: "Nhà riêng khách hàng (nội thành TP.HCM)",
      dropoffDefault: "Sân bay TSN → Đưa xe về lại nhà khách",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      defaultFare: 320000,
      isActive: true,
      createdAt: iso(now - 10 * 24 * hour),
      updatedAt: iso(now - 10 * 24 * hour)
    },
    {
      id: "rt-4",
      name: "Lái hộ đi Vũng Tàu 1 chiều (xe khách số sàn)",
      serviceType: "LONG_DISTANCE",
      pickupDefault: "TP. Hồ Chí Minh",
      dropoffDefault: "Bãi Sau, TP. Vũng Tàu",
      vehicleType: "SUV_7",
      transmission: "MANUAL",
      defaultFare: 850000,
      isActive: true,
      createdAt: iso(now - 10 * 24 * hour),
      updatedAt: iso(now - 10 * 24 * hour)
    },
    {
      id: "rt-5",
      name: "Lái hộ đi Bình Dương / Biên Hòa (trong ngày)",
      serviceType: "LONG_DISTANCE",
      pickupDefault: "TP. Hồ Chí Minh",
      dropoffDefault: "TP. Thủ Dầu Một, Bình Dương",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      defaultFare: 450000,
      isActive: true,
      createdAt: iso(now - 10 * 24 * hour),
      updatedAt: iso(now - 10 * 24 * hour)
    },
    {
      id: "rt-6",
      name: "Giao nhận xe đi bảo dưỡng / đăng kiểm hộ",
      serviceType: "CAR_DELIVERY",
      pickupDefault: "Nhà / Văn phòng khách hàng",
      dropoffDefault: "Hãng xe / Trung tâm bảo dưỡng nội thành",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      defaultFare: 220000,
      isActive: true,
      createdAt: iso(now - 10 * 24 * hour),
      updatedAt: iso(now - 10 * 24 * hour)
    }
  ];

  const dayKey = formatDayKey(new Date(now));
  const rides: StoredRide[] = [
    {
      id: "ride-1",
      code: `BC-${dayKey}-001`,
      status: "OPEN",
      dispatchMode: "POOL",
      serviceType: "AFTER_PARTY",
      isScheduled: false,
      scheduledAt: null,
      customerName: "Anh Hoàng Minh",
      customerPhone: "0912345678",
      pickupAddress: "Nhà hàng Hải Sản Phố, 25 Nguyễn Huệ, Quận 1",
      dropoffAddress: "Chung cư Masteri Thảo Điền, TP. Thủ Đức",
      note: "Khách đã uống rượu bia, xe đang đậu bãi hầm B1, cần lái êm về tận hầm nhà",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      customerVehicleModel: "Mercedes C300 (Trắng)",
      customerLicensePlate: "51K-888.68",
      fareAmount: 280000,
      paymentMethod: "CASH",
      routePresetId: "rt-1",
      createdBy: "usr-admin-1",
      driverId: null,
      assignedAt: null,
      enRouteAt: null,
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      vehicleConditionNote: null,
      driverNote: null,
      createdAt: iso(now - 8 * min),
      updatedAt: iso(now - 8 * min)
    },
    {
      id: "ride-2",
      code: `BC-${dayKey}-002`,
      status: "OPEN",
      dispatchMode: "POOL",
      serviceType: "LONG_DISTANCE",
      isScheduled: true,
      scheduledAt: iso(now + 4 * hour),
      customerName: "Anh Minh Quân",
      customerPhone: "0938112233",
      pickupAddress: "Vinhomes Central Park, Bình Thạnh",
      dropoffAddress: "Bãi Sau, TP. Vũng Tàu",
      note: "Xe khách số sàn, gia đình 5 người đi nghỉ cuối tuần (yêu cầu bằng B2+)",
      vehicleType: "SUV_7",
      transmission: "MANUAL",
      customerVehicleModel: "Toyota Fortuner (Đen)",
      customerLicensePlate: "51G-456.78",
      fareAmount: 850000,
      paymentMethod: "BANK_TRANSFER",
      routePresetId: "rt-4",
      createdBy: "usr-admin-1",
      driverId: null,
      assignedAt: null,
      enRouteAt: null,
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      vehicleConditionNote: null,
      driverNote: null,
      createdAt: iso(now - 20 * min),
      updatedAt: iso(now - 20 * min)
    },
    {
      id: "ride-3",
      code: `BC-${dayKey}-003`,
      status: "ASSIGNED",
      dispatchMode: "DIRECT",
      serviceType: "CITY_TRIP",
      isScheduled: true,
      scheduledAt: iso(now + 2 * hour),
      customerName: "Chị Bích Thủy",
      customerPhone: "0908776655",
      pickupAddress: "141 Nguyễn Huệ, Quận 1",
      dropoffAddress: "Sân bay TSN → Đưa xe về nhà tại Phú Mỹ Hưng, Q7",
      note: "Đưa khách ra ga Quốc nội rồi lái xe khách về đậu tại hầm B2 tòa nhà",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      customerVehicleModel: "Mazda CX-5 (Đỏ)",
      customerLicensePlate: "51H-224.68",
      fareAmount: 350000,
      paymentMethod: "COMPANY_ACCOUNT",
      routePresetId: "rt-3",
      createdBy: "usr-admin-1",
      driverId: "usr-driver-1",
      assignedAt: iso(now - 25 * min),
      enRouteAt: null,
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      vehicleConditionNote: null,
      driverNote: null,
      createdAt: iso(now - 30 * min),
      updatedAt: iso(now - 25 * min)
    },
    {
      id: "ride-4",
      code: `BC-${dayKey}-004`,
      status: "IN_PROGRESS",
      dispatchMode: "DIRECT",
      serviceType: "AFTER_PARTY",
      isScheduled: false,
      scheduledAt: null,
      customerName: "Anh Quốc Khánh",
      customerPhone: "0977889900",
      pickupAddress: "Bitexco Financial Tower, Quận 1",
      dropoffAddress: "Khu dân cư Him Lam, Quận 7",
      note: "Khách đi tiếp khách đối tác, cần hóa đơn công ty",
      vehicleType: "SUV_7",
      transmission: "AUTOMATIC",
      customerVehicleModel: "VinFast VF8 (Xám)",
      customerLicensePlate: "51K-701.29",
      fareAmount: 320000,
      paymentMethod: "COMPANY_ACCOUNT",
      routePresetId: "rt-2",
      createdBy: "usr-admin-1",
      driverId: "usr-driver-2",
      assignedAt: iso(now - 50 * min),
      enRouteAt: iso(now - 42 * min),
      startedAt: iso(now - 25 * min),
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      vehicleConditionNote: "Xe nguyên vẹn, pin 78%, đã chụp ảnh 4 góc xe trước khi chạy",
      driverNote: null,
      createdAt: iso(now - 55 * min),
      updatedAt: iso(now - 25 * min)
    },
    {
      id: "ride-5",
      code: `BC-${dayKey}-005`,
      status: "COMPLETED",
      dispatchMode: "POOL",
      serviceType: "CAR_DELIVERY",
      isScheduled: false,
      scheduledAt: null,
      customerName: "Chị Thu Hà",
      customerPhone: "0918998877",
      pickupAddress: "180 Pasteur, Quận 3",
      dropoffAddress: "Toyota Hiroshima Tân Cảng, Bình Thạnh",
      note: "Giao xe đi bảo dưỡng định kỳ mốc 20.000km, chìa khóa gửi lễ tân",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      customerVehicleModel: "Toyota Camry (Đen)",
      customerLicensePlate: "51G-909.15",
      fareAmount: 220000,
      paymentMethod: "CASH",
      routePresetId: "rt-6",
      createdBy: "usr-admin-1",
      driverId: "usr-driver-1",
      assignedAt: iso(now - 3 * hour),
      enRouteAt: iso(now - 2.9 * hour),
      startedAt: iso(now - 2.6 * hour),
      completedAt: iso(now - 2 * hour),
      cancelledAt: null,
      cancelReason: null,
      vehicleConditionNote: "Xe không trầy xước, đã nhận chìa khóa và sổ bảo dưỡng",
      driverNote: "Đã bàn giao xe cho cố vấn dịch vụ hãng và thu đủ tiền mặt",
      createdAt: iso(now - 3.1 * hour),
      updatedAt: iso(now - 2 * hour)
    },
    {
      id: "ride-6",
      code: `BC-${dayKey}-006`,
      status: "COMPLETED",
      dispatchMode: "DIRECT",
      serviceType: "LONG_DISTANCE",
      isScheduled: false,
      scheduledAt: null,
      customerName: "Anh Đức Mạnh",
      customerPhone: "0966554433",
      pickupAddress: "Landmark 81, Bình Thạnh",
      dropoffAddress: "TP. Thủ Dầu Một, Bình Dương",
      note: null,
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      customerVehicleModel: "Honda CR-V (Trắng)",
      customerLicensePlate: "51K-345.12",
      fareAmount: 450000,
      paymentMethod: "BANK_TRANSFER",
      routePresetId: "rt-5",
      createdBy: "usr-admin-1",
      driverId: "usr-driver-1",
      assignedAt: iso(now - 5 * hour),
      enRouteAt: iso(now - 4.8 * hour),
      startedAt: iso(now - 4.5 * hour),
      completedAt: iso(now - 3.5 * hour),
      cancelledAt: null,
      cancelReason: null,
      vehicleConditionNote: "Xe nguyên vẹn, đã kiểm tra giấy tờ xe",
      driverNote: "Đã bàn giao xe tận nhà, khách chuyển khoản công ty",
      createdAt: iso(now - 5.1 * hour),
      updatedAt: iso(now - 3.5 * hour)
    },
    {
      id: "ride-7",
      code: `BC-${dayKey}-007`,
      status: "CANCELLED",
      dispatchMode: "POOL",
      serviceType: "AFTER_PARTY",
      isScheduled: false,
      scheduledAt: null,
      customerName: "Anh Tuấn Kiệt",
      customerPhone: "0945667788",
      pickupAddress: "Crescent Mall, Quận 7",
      dropoffAddress: "Chung cư Sunrise City, Quận 7",
      note: null,
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      customerVehicleModel: "Hyundai Santa Fe (Bạc)",
      customerLicensePlate: "51H-612.90",
      fareAmount: 250000,
      paymentMethod: "CASH",
      routePresetId: null,
      createdBy: "usr-admin-1",
      driverId: null,
      assignedAt: null,
      enRouteAt: null,
      startedAt: null,
      completedAt: null,
      cancelledAt: iso(now - 1.5 * hour),
      cancelReason: "Người nhà khách đã tới lái xe về hộ",
      vehicleConditionNote: null,
      driverNote: null,
      createdAt: iso(now - 2 * hour),
      updatedAt: iso(now - 1.5 * hour)
    }
  ];

  const events: RideEvent[] = [
    {
      id: "ev-1",
      rideId: "ride-1",
      actorId: "usr-admin-1",
      action: "CREATED",
      fromStatus: null,
      toStatus: "OPEN",
      note: "Tạo cuốc lái hộ sau tiệc và đẩy lên sàn chung",
      createdAt: iso(now - 8 * min)
    },
    {
      id: "ev-2",
      rideId: "ride-2",
      actorId: "usr-admin-1",
      action: "CREATED",
      fromStatus: null,
      toStatus: "OPEN",
      note: "Tạo cuốc lái hộ đặt trước (xe số sàn) và đẩy lên sàn chung",
      createdAt: iso(now - 20 * min)
    },
    {
      id: "ev-3",
      rideId: "ride-3",
      actorId: "usr-admin-1",
      action: "CREATED",
      fromStatus: null,
      toStatus: "ASSIGNED",
      note: "Điều phối tạo cuốc và gán đích danh cho Trần Văn Hùng",
      createdAt: iso(now - 30 * min)
    },
    {
      id: "ev-4",
      rideId: "ride-4",
      actorId: "usr-admin-1",
      action: "CREATED",
      fromStatus: null,
      toStatus: "ASSIGNED",
      note: "Điều phối gán cho Lê Quốc Bảo",
      createdAt: iso(now - 55 * min)
    },
    {
      id: "ev-5",
      rideId: "ride-4",
      actorId: "usr-driver-2",
      action: "STATUS_CHANGED",
      fromStatus: "ASSIGNED",
      toStatus: "EN_ROUTE_PICKUP",
      note: "Tài xế bắt đầu di chuyển đến điểm nhận xe khách",
      createdAt: iso(now - 42 * min)
    },
    {
      id: "ev-6",
      rideId: "ride-4",
      actorId: "usr-driver-2",
      action: "STATUS_CHANGED",
      fromStatus: "EN_ROUTE_PICKUP",
      toStatus: "IN_PROGRESS",
      note: "Xe nguyên vẹn, pin 78%, đã chụp ảnh 4 góc xe trước khi chạy",
      createdAt: iso(now - 25 * min)
    },
    {
      id: "ev-7",
      rideId: "ride-5",
      actorId: "usr-driver-1",
      action: "STATUS_CHANGED",
      fromStatus: "IN_PROGRESS",
      toStatus: "COMPLETED",
      note: "Đã bàn giao xe cho cố vấn dịch vụ hãng và thu đủ tiền mặt",
      createdAt: iso(now - 2 * hour)
    },
    {
      id: "ev-8",
      rideId: "ride-7",
      actorId: "usr-admin-1",
      action: "CANCELLED",
      fromStatus: "OPEN",
      toStatus: "CANCELLED",
      note: "Lý do hủy: Người nhà khách đã tới lái xe về hộ",
      createdAt: iso(now - 1.5 * hour)
    }
  ];

  return {
    users,
    routes,
    rides,
    events,
    tokens: new Map(),
    rideSeq: rides.length
  };
}

function formatDayKey(d: Date): string {
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

function sanitizeUser(u: StoredUser): Profile {
  const { password: _password, ...profile } = u;
  return profile;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS"
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

export function createDemoServer() {
  const store = createInitialStore();
  const sseClients = new Set<ServerResponse>();

  const broadcast = (event: RealtimeChangeEvent) => {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  const countActiveRides = (driverId: string, excludeRideId?: string) =>
    store.rides.filter(
      (r) =>
        r.driverId === driverId &&
        r.id !== excludeRideId &&
        ACTIVE_EXECUTION_STATUSES.includes(r.status)
    ).length;

  const syncDriverStatus = (driverId: string | null) => {
    if (!driverId) return;
    const driver = store.users.find((u) => u.id === driverId);
    if (!driver) return;
    const activeCount = countActiveRides(driverId);
    const nextStatus = computeDriverStatusAfterRideChange(
      driver.driverStatus,
      activeCount
    );
    if (nextStatus !== driver.driverStatus) {
      driver.driverStatus = nextStatus;
      driver.updatedAt = new Date().toISOString();
      broadcast({ type: "driver:changed", driverId });
    }
  };

  const addEvent = (
    rideId: string,
    actorId: string,
    action: RideEventAction,
    fromStatus: RideStatus | null,
    toStatus: RideStatus | null,
    note: string | null
  ) => {
    store.events.push({
      id: `ev-${randomUUID().slice(0, 8)}`,
      rideId,
      actorId,
      action,
      fromStatus,
      toStatus,
      note,
      createdAt: new Date().toISOString()
    });
  };

  const hydrateRide = (ride: StoredRide, includeEvents = false): Ride => {
    const driver = ride.driverId
      ? store.users.find((u) => u.id === ride.driverId)
      : null;
    const creator = store.users.find((u) => u.id === ride.createdBy) || null;
    const routePreset = ride.routePresetId
      ? store.routes.find((rt) => rt.id === ride.routePresetId) || null
      : null;

    const events = includeEvents
      ? store.events
          .filter((e) => e.rideId === ride.id)
          .sort(
            (a, b) =>
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          )
          .map((e) => {
            const actor = store.users.find((u) => u.id === e.actorId);
            return {
              ...e,
              actor: actor
                ? {
                    id: actor.id,
                    fullName: actor.fullName,
                    role: actor.role,
                    phone: actor.phone
                  }
                : null
            };
          })
      : undefined;

    return {
      ...ride,
      driver: driver ? sanitizeUser(driver) : null,
      creator: creator
        ? {
            id: creator.id,
            fullName: creator.fullName,
            role: creator.role,
            phone: creator.phone
          }
        : null,
      routePreset,
      events
    };
  };

  const getAuthUser = (req: IncomingMessage): StoredUser | null => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) return null;
    const userId = store.tokens.get(token);
    if (!userId) return null;
    const user = store.users.find((u) => u.id === userId && u.isActive);
    return user || null;
  };

  const isDispatcher = (user: StoredUser) =>
    user.role === "ADMIN" || user.role === "DISPATCHER";

  const heartbeat = setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(": ping\n\n");
      } catch {
        sseClients.delete(client);
      }
    }
  }, 20000);
  heartbeat.unref();

  const server = http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS"
      });
      res.end();
      return;
    }

    const url = new URL(req.url || "/", "http://localhost");
    const pathname = url.pathname;
    const method = req.method || "GET";

    try {
      // Health
      if (method === "GET" && pathname === "/health") {
        sendJson(res, 200, { ok: true, mode: "demo" });
        return;
      }

      // SSE Realtime stream
      if (method === "GET" && pathname === "/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*"
        });
        res.write(`data: ${JSON.stringify({ connected: true })}\n\n`);
        sseClients.add(res);
        req.on("close", () => {
          sseClients.delete(res);
        });
        return;
      }

      // Auth: Login
      if (method === "POST" && pathname === "/auth/login") {
        const body = (await readJsonBody(req)) as {
          phone?: string;
          password?: string;
        };
        const normalized = normalizePhone(body.phone || "");
        const user = store.users.find(
          (u) => u.phone === normalized && u.password === body.password
        );
        if (!user) {
          sendJson(res, 401, {
            error: "Số điện thoại hoặc mật khẩu không đúng."
          });
          return;
        }
        if (!user.isActive) {
          sendJson(res, 403, {
            error: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên."
          });
          return;
        }
        const token = randomUUID();
        store.tokens.set(token, user.id);
        sendJson(res, 200, { accessToken: token, user: sanitizeUser(user) });
        return;
      }

      // Auth: Logout
      if (method === "POST" && pathname === "/auth/logout") {
        const header = req.headers.authorization || "";
        const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
        if (token) store.tokens.delete(token);
        sendJson(res, 200, { ok: true });
        return;
      }

      // All remaining routes require auth
      const user = getAuthUser(req);
      if (!user) {
        sendJson(res, 401, { error: "Vui lòng đăng nhập để tiếp tục." });
        return;
      }

      if (method === "GET" && pathname === "/auth/me") {
        sendJson(res, 200, { user: sanitizeUser(user) });
        return;
      }

      if (method === "POST" && pathname === "/auth/change-password") {
        const body = (await readJsonBody(req)) as { newPassword?: string };
        if (!body.newPassword || body.newPassword.length < 6) {
          sendJson(res, 400, { error: "Mật khẩu mới tối thiểu 6 ký tự." });
          return;
        }
        user.password = body.newPassword;
        user.updatedAt = new Date().toISOString();
        sendJson(res, 200, { ok: true });
        return;
      }

      // Rides: List
      if (method === "GET" && pathname === "/rides") {
        const scope = url.searchParams.get("scope");
        const status = url.searchParams.get("status");
        const scheduled = url.searchParams.get("scheduled");
        const driverId = url.searchParams.get("driverId");
        const vehicleType = url.searchParams.get("vehicleType");
        const transmission = url.searchParams.get("transmission");
        const serviceType = url.searchParams.get("serviceType");
        const search = url.searchParams.get("search")?.trim().toLowerCase();
        const dateFrom = url.searchParams.get("dateFrom");
        const dateTo = url.searchParams.get("dateTo");

        let list = [...store.rides];

        // RBAC mirror of Supabase RLS
        if (user.role === "DRIVER") {
          list = list.filter(
            (r) => r.status === "OPEN" || r.driverId === user.id
          );
        }

        if (scope === "pool") {
          list = list.filter((r) => r.status === "OPEN");
        } else if (scope === "mine") {
          list = list.filter((r) => r.driverId === user.id);
        }

        if (status && status !== "ALL") {
          if (status === "ACTIVE_GROUP") {
            list = list.filter((r) =>
              ["OPEN", "ASSIGNED", "EN_ROUTE_PICKUP", "IN_PROGRESS"].includes(
                r.status
              )
            );
          } else {
            list = list.filter((r) => r.status === status);
          }
        }

        if (scheduled === "now") list = list.filter((r) => !r.isScheduled);
        if (scheduled === "scheduled") list = list.filter((r) => r.isScheduled);
        if (driverId) list = list.filter((r) => r.driverId === driverId);
        if (vehicleType && vehicleType !== "ALL") {
          list = list.filter((r) => r.vehicleType === vehicleType);
        }
        if (transmission && transmission !== "ALL") {
          list = list.filter((r) => r.transmission === transmission);
        }
        if (serviceType && serviceType !== "ALL") {
          list = list.filter((r) => r.serviceType === serviceType);
        }
        if (dateFrom) {
          const fromTs = new Date(dateFrom).getTime();
          list = list.filter((r) => new Date(r.createdAt).getTime() >= fromTs);
        }
        if (dateTo) {
          const toTs = new Date(dateTo).getTime();
          list = list.filter((r) => new Date(r.createdAt).getTime() <= toTs);
        }

        let hydrated = list
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
          .map((r) => hydrateRide(r, false));

        if (search) {
          hydrated = hydrated.filter(
            (r) =>
              r.code.toLowerCase().includes(search) ||
              r.customerName.toLowerCase().includes(search) ||
              r.customerPhone.toLowerCase().includes(search) ||
              r.pickupAddress.toLowerCase().includes(search) ||
              r.dropoffAddress.toLowerCase().includes(search) ||
              (r.customerLicensePlate?.toLowerCase().includes(search) ?? false) ||
              (r.customerVehicleModel?.toLowerCase().includes(search) ?? false) ||
              (r.driver?.fullName.toLowerCase().includes(search) ?? false) ||
              (r.driver?.homeArea?.toLowerCase().includes(search) ?? false)
          );
        }

        sendJson(res, 200, { rides: hydrated });
        return;
      }

      // Rides: Create
      if (method === "POST" && pathname === "/rides") {
        if (!isDispatcher(user)) {
          sendJson(res, 403, { error: "Chỉ Điều phối/Admin mới được tạo cuốc." });
          return;
        }
        const parsed = createRideSchema.safeParse(await readJsonBody(req));
        if (!parsed.success) {
          sendJson(res, 400, {
            error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ"
          });
          return;
        }
        const d = parsed.data;
        let driverId: string | null = null;
        let status: RideStatus = "OPEN";
        let assignedAt: string | null = null;

        if (d.dispatchMode === "DIRECT" && d.driverId) {
          const target = store.users.find(
            (u) => u.id === d.driverId && u.role === "DRIVER" && u.isActive
          );
          if (!target) {
            sendJson(res, 404, { error: "Không tìm thấy tài xế được chọn." });
            return;
          }
          const licenseCheck = canDriverOperateVehicle(
            target.licenseClass,
            d.vehicleType,
            d.transmission
          );
          if (!licenseCheck.ok) {
            sendJson(res, 400, {
              error: licenseCheck.message,
              code: licenseCheck.code
            });
            return;
          }
          driverId = target.id;
          status = "ASSIGNED";
          assignedAt = new Date().toISOString();
        }

        store.rideSeq += 1;
        const nowIso = new Date().toISOString();
        const code = `BC-${formatDayKey(new Date())}-${String(store.rideSeq).padStart(3, "0")}`;

        const newRide: StoredRide = {
          id: `ride-${randomUUID().slice(0, 8)}`,
          code,
          status,
          dispatchMode: d.dispatchMode,
          serviceType: d.serviceType,
          isScheduled: d.isScheduled,
          scheduledAt: d.isScheduled ? d.scheduledAt ?? null : null,
          customerName: d.customerName,
          customerPhone: d.customerPhone,
          pickupAddress: d.pickupAddress,
          dropoffAddress: d.dropoffAddress,
          note: d.note?.trim() || null,
          vehicleType: d.vehicleType,
          transmission: d.transmission,
          customerVehicleModel: d.customerVehicleModel ?? null,
          customerLicensePlate: d.customerLicensePlate ?? null,
          fareAmount: d.fareAmount,
          paymentMethod: d.paymentMethod,
          routePresetId: d.routePresetId || null,
          createdBy: user.id,
          driverId,
          assignedAt,
          enRouteAt: null,
          startedAt: null,
          completedAt: null,
          cancelledAt: null,
          cancelReason: null,
          vehicleConditionNote: null,
          driverNote: null,
          createdAt: nowIso,
          updatedAt: nowIso
        };

        store.rides.unshift(newRide);
        const driverName = driverId
          ? store.users.find((u) => u.id === driverId)?.fullName
          : null;
        addEvent(
          newRide.id,
          user.id,
          "CREATED",
          null,
          newRide.status,
          driverName
            ? `Tạo cuốc và gán đích danh cho tài xế ${driverName}`
            : "Tạo cuốc và đẩy lên sàn chung"
        );

        broadcast({
          type: "ride:changed",
          action: "CREATED",
          rideId: newRide.id,
          status: newRide.status,
          driverId: newRide.driverId,
          code: newRide.code
        });

        sendJson(res, 201, { ride: hydrateRide(newRide, true) });
        return;
      }

      // Ride by ID routes
      const rideMatch = pathname.match(/^\/rides\/([^/]+)(?:\/(claim|assign|release|status|cancel))?$/);
      if (rideMatch) {
        const [, rideId, subAction] = rideMatch;
        const ride = store.rides.find((r) => r.id === rideId);
        if (!ride) {
          sendJson(res, 404, { error: "Không tìm thấy cuốc xe." });
          return;
        }

        // GET /rides/:id
        if (method === "GET" && !subAction) {
          if (
            user.role === "DRIVER" &&
            ride.status !== "OPEN" &&
            ride.driverId !== user.id
          ) {
            sendJson(res, 403, { error: "Bạn không có quyền xem cuốc này." });
            return;
          }
          sendJson(res, 200, { ride: hydrateRide(ride, true) });
          return;
        }

        // PATCH /rides/:id
        if (method === "PATCH" && !subAction) {
          if (!isDispatcher(user)) {
            sendJson(res, 403, { error: "Không có quyền chỉnh sửa cuốc." });
            return;
          }
          if (ride.status === "COMPLETED" || ride.status === "CANCELLED") {
            sendJson(res, 400, {
              error: "Không thể sửa cuốc đã hoàn thành hoặc đã hủy."
            });
            return;
          }
          const parsed = updateRideSchema.safeParse(await readJsonBody(req));
          if (!parsed.success) {
            sendJson(res, 400, {
              error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ"
            });
            return;
          }
          const patch = parsed.data;
          const nextVehicleType = patch.vehicleType ?? ride.vehicleType;
          const nextTransmission = patch.transmission ?? ride.transmission;
          if (ride.driverId) {
            const assignedDriver = store.users.find((u) => u.id === ride.driverId);
            if (assignedDriver) {
              const licenseCheck = canDriverOperateVehicle(
                assignedDriver.licenseClass,
                nextVehicleType,
                nextTransmission
              );
              if (!licenseCheck.ok) {
                sendJson(res, 400, {
                  error: licenseCheck.message,
                  code: licenseCheck.code
                });
                return;
              }
            }
          }
          if (patch.serviceType !== undefined) ride.serviceType = patch.serviceType;
          if (patch.customerName !== undefined) ride.customerName = patch.customerName;
          if (patch.customerPhone !== undefined) ride.customerPhone = patch.customerPhone;
          if (patch.pickupAddress !== undefined) ride.pickupAddress = patch.pickupAddress;
          if (patch.dropoffAddress !== undefined) ride.dropoffAddress = patch.dropoffAddress;
          if (patch.note !== undefined) ride.note = patch.note?.trim() || null;
          if (patch.vehicleType !== undefined) ride.vehicleType = patch.vehicleType;
          if (patch.transmission !== undefined) ride.transmission = patch.transmission;
          if (patch.customerVehicleModel !== undefined) {
            ride.customerVehicleModel = patch.customerVehicleModel;
          }
          if (patch.customerLicensePlate !== undefined) {
            ride.customerLicensePlate = patch.customerLicensePlate;
          }
          if (patch.fareAmount !== undefined) ride.fareAmount = patch.fareAmount;
          if (patch.paymentMethod !== undefined) ride.paymentMethod = patch.paymentMethod;
          if (patch.isScheduled !== undefined) {
            ride.isScheduled = patch.isScheduled;
            if (!patch.isScheduled) ride.scheduledAt = null;
          }
          if (patch.scheduledAt !== undefined && ride.isScheduled) {
            ride.scheduledAt = patch.scheduledAt;
          }
          if (patch.routePresetId !== undefined) ride.routePresetId = patch.routePresetId;
          ride.updatedAt = new Date().toISOString();

          addEvent(
            ride.id,
            user.id,
            "UPDATED",
            ride.status,
            ride.status,
            "Điều phối cập nhật thông tin cuốc"
          );
          broadcast({
            type: "ride:changed",
            action: "UPDATED",
            rideId: ride.id,
            status: ride.status,
            driverId: ride.driverId,
            code: ride.code
          });
          sendJson(res, 200, { ride: hydrateRide(ride, true) });
          return;
        }

        // POST /rides/:id/claim (Atomic in single-threaded Node event loop)
        if (method === "POST" && subAction === "claim") {
          const check = canDriverClaimRide(user, ride);
          if (!check.ok) {
            const statusCode =
              check.code === "RIDE_ALREADY_TAKEN"
                ? 409
                : check.code === "FORBIDDEN"
                  ? 403
                  : 400;
            sendJson(res, statusCode, { error: check.message, code: check.code });
            return;
          }
          const nowIso = new Date().toISOString();
          ride.driverId = user.id;
          ride.status = "ASSIGNED";
          ride.assignedAt = nowIso;
          ride.updatedAt = nowIso;

          addEvent(
            ride.id,
            user.id,
            "CLAIMED",
            "OPEN",
            "ASSIGNED",
            "Tài xế tự nhận cuốc từ sàn chung"
          );
          broadcast({
            type: "ride:changed",
            action: "CLAIMED",
            rideId: ride.id,
            status: ride.status,
            driverId: ride.driverId,
            code: ride.code
          });
          sendJson(res, 200, { ride: hydrateRide(ride, true) });
          return;
        }

        // POST /rides/:id/assign
        if (method === "POST" && subAction === "assign") {
          if (!isDispatcher(user)) {
            sendJson(res, 403, { error: "Chỉ Điều phối mới có quyền gán cuốc." });
            return;
          }
          if (ride.status === "COMPLETED" || ride.status === "CANCELLED") {
            sendJson(res, 400, {
              error: "Không thể gán tài xế cho cuốc đã kết thúc."
            });
            return;
          }
          const body = (await readJsonBody(req)) as { driverId?: string | null };
          const prevDriverId = ride.driverId;
          const prevStatus = ride.status;
          const nowIso = new Date().toISOString();

          if (!body.driverId) {
            ride.driverId = null;
            ride.status = "OPEN";
            ride.dispatchMode = "POOL";
            ride.assignedAt = null;
            ride.enRouteAt = null;
            ride.startedAt = null;
            ride.updatedAt = nowIso;
            syncDriverStatus(prevDriverId);
            addEvent(
              ride.id,
              user.id,
              "RELEASED",
              prevStatus,
              "OPEN",
              "Điều phối rút cuốc về sàn chung"
            );
          } else {
            const target = store.users.find(
              (u) => u.id === body.driverId && u.role === "DRIVER" && u.isActive
            );
            if (!target) {
              sendJson(res, 404, { error: "Không tìm thấy tài xế hợp lệ." });
              return;
            }
            const licenseCheck = canDriverOperateVehicle(
              target.licenseClass,
              ride.vehicleType,
              ride.transmission
            );
            if (!licenseCheck.ok) {
              sendJson(res, 400, {
                error: licenseCheck.message,
                code: licenseCheck.code
              });
              return;
            }
            ride.driverId = target.id;
            ride.status = "ASSIGNED";
            ride.dispatchMode = "DIRECT";
            ride.assignedAt = nowIso;
            ride.enRouteAt = null;
            ride.startedAt = null;
            ride.updatedAt = nowIso;
            if (prevDriverId && prevDriverId !== target.id) {
              syncDriverStatus(prevDriverId);
            }
            addEvent(
              ride.id,
              user.id,
              "ASSIGNED",
              prevStatus,
              "ASSIGNED",
              `Điều phối gán cho tài xế ${target.fullName}`
            );
          }

          broadcast({
            type: "ride:changed",
            action: "ASSIGNED",
            rideId: ride.id,
            status: ride.status,
            driverId: ride.driverId,
            code: ride.code
          });
          sendJson(res, 200, { ride: hydrateRide(ride, true) });
          return;
        }

        // POST /rides/:id/release
        if (method === "POST" && subAction === "release") {
          const body = (await readJsonBody(req)) as { reason?: string };
          const reason = (body.reason || "").trim();
          if (reason.length < 3) {
            sendJson(res, 400, {
              error: "Vui lòng nhập lý do nhả cuốc (tối thiểu 3 ký tự)."
            });
            return;
          }
          const check = canDriverReleaseRide(user.id, ride);
          if (!check.ok) {
            sendJson(res, check.code === "FORBIDDEN" ? 403 : 400, {
              error: check.message
            });
            return;
          }
          const nowIso = new Date().toISOString();
          ride.driverId = null;
          ride.status = "OPEN";
          ride.dispatchMode = "POOL";
          ride.assignedAt = null;
          ride.updatedAt = nowIso;

          addEvent(
            ride.id,
            user.id,
            "RELEASED",
            "ASSIGNED",
            "OPEN",
            `Tài xế nhả cuốc: ${reason}`
          );
          broadcast({
            type: "ride:changed",
            action: "RELEASED",
            rideId: ride.id,
            status: ride.status,
            driverId: null,
            code: ride.code
          });
          sendJson(res, 200, { ride: hydrateRide(ride, true) });
          return;
        }

        // POST /rides/:id/status
        if (method === "POST" && subAction === "status") {
          if (!isDispatcher(user) && ride.driverId !== user.id) {
            sendJson(res, 403, { error: "Bạn không phụ trách cuốc xe này." });
            return;
          }
          const body = (await readJsonBody(req)) as {
            nextStatus?: RideStatus;
            driverNote?: string | null;
            vehicleConditionNote?: string | null;
          };
          const nextStatus = body.nextStatus;
          if (!nextStatus || !canTransitionRideStatus(ride.status, nextStatus)) {
            sendJson(res, 400, { error: "Bước chuyển trạng thái không hợp lệ." });
            return;
          }

          if (nextStatus === "EN_ROUTE_PICKUP" && ride.driverId) {
            const check = canDriverStartPickup(
              countActiveRides(ride.driverId, ride.id)
            );
            if (!check.ok) {
              sendJson(res, 409, { error: check.message, code: check.code });
              return;
            }
          }

          const prevStatus = ride.status;
          const nowIso = new Date().toISOString();
          ride.status = nextStatus;
          if (nextStatus === "EN_ROUTE_PICKUP") ride.enRouteAt = nowIso;
          if (nextStatus === "IN_PROGRESS") ride.startedAt = nowIso;
          if (nextStatus === "COMPLETED") ride.completedAt = nowIso;
          if (
            body.vehicleConditionNote !== undefined &&
            body.vehicleConditionNote !== null
          ) {
            ride.vehicleConditionNote = body.vehicleConditionNote.trim() || null;
          }
          if (body.driverNote !== undefined && body.driverNote !== null) {
            ride.driverNote = body.driverNote.trim() || null;
          }
          ride.updatedAt = nowIso;

          syncDriverStatus(ride.driverId);

          const defaultNote =
            nextStatus === "EN_ROUTE_PICKUP"
              ? "Tài xế bắt đầu di chuyển đến điểm nhận xe khách"
              : nextStatus === "IN_PROGRESS"
                ? "Đã nhận xe khách và bắt đầu lái hộ"
                : "Đã bàn giao xe khách và hoàn thành chuyến";

          const eventNote =
            nextStatus === "IN_PROGRESS"
              ? body.vehicleConditionNote?.trim() ||
                body.driverNote?.trim() ||
                defaultNote
              : body.driverNote?.trim() || defaultNote;

          addEvent(
            ride.id,
            user.id,
            "STATUS_CHANGED",
            prevStatus,
            nextStatus,
            eventNote
          );
          broadcast({
            type: "ride:changed",
            action: "STATUS_CHANGED",
            rideId: ride.id,
            status: ride.status,
            driverId: ride.driverId,
            code: ride.code
          });
          sendJson(res, 200, { ride: hydrateRide(ride, true) });
          return;
        }

        // POST /rides/:id/cancel
        if (method === "POST" && subAction === "cancel") {
          if (!isDispatcher(user)) {
            sendJson(res, 403, { error: "Chỉ Điều phối mới có quyền hủy cuốc." });
            return;
          }
          const body = (await readJsonBody(req)) as { reason?: string };
          const reason = (body.reason || "").trim();
          if (reason.length < 3) {
            sendJson(res, 400, {
              error: "Vui lòng nhập lý do hủy cuốc (tối thiểu 3 ký tự)."
            });
            return;
          }
          if (ride.status === "COMPLETED" || ride.status === "CANCELLED") {
            sendJson(res, 400, {
              error: "Không thể hủy cuốc đã hoàn thành hoặc đã hủy."
            });
            return;
          }

          const prevStatus = ride.status;
          const nowIso = new Date().toISOString();
          ride.status = "CANCELLED";
          ride.cancelledAt = nowIso;
          ride.cancelReason = reason;
          ride.updatedAt = nowIso;

          syncDriverStatus(ride.driverId);
          addEvent(
            ride.id,
            user.id,
            "CANCELLED",
            prevStatus,
            "CANCELLED",
            `Lý do hủy: ${reason}`
          );
          broadcast({
            type: "ride:changed",
            action: "CANCELLED",
            rideId: ride.id,
            status: ride.status,
            driverId: ride.driverId,
            code: ride.code
          });
          sendJson(res, 200, { ride: hydrateRide(ride, true) });
          return;
        }
      }

      // Drivers: List
      if (method === "GET" && pathname === "/drivers") {
        const drivers = store.users
          .filter((u) => u.role === "DRIVER")
          .sort((a, b) => a.fullName.localeCompare(b.fullName, "vi"))
          .map(sanitizeUser);
        sendJson(res, 200, { drivers });
        return;
      }

      // Drivers: Create
      if (method === "POST" && pathname === "/drivers") {
        if (!isDispatcher(user)) {
          sendJson(res, 403, { error: "Không có quyền tạo tài xế." });
          return;
        }
        const parsed = createDriverSchema.safeParse(await readJsonBody(req));
        if (!parsed.success) {
          sendJson(res, 400, {
            error: parsed.error.issues[0]?.message || "Dữ liệu tài xế không hợp lệ"
          });
          return;
        }
        const d = parsed.data;
        if (store.users.some((u) => u.phone === d.phone)) {
          sendJson(res, 409, { error: "Số điện thoại này đã tồn tại trong hệ thống." });
          return;
        }
        const nowIso = new Date().toISOString();
        const created: StoredUser = {
          id: `usr-driver-${randomUUID().slice(0, 6)}`,
          phone: d.phone,
          password: d.password,
          fullName: d.fullName,
          role: "DRIVER",
          isActive: true,
          licenseClass: d.licenseClass,
          licenseNumber: d.licenseNumber ?? null,
          experienceYears: d.experienceYears ?? null,
          homeArea: d.homeArea ?? null,
          driverStatus: "AVAILABLE",
          createdAt: nowIso,
          updatedAt: nowIso
        };
        store.users.push(created);
        broadcast({ type: "driver:changed", driverId: created.id });
        sendJson(res, 201, { driver: sanitizeUser(created) });
        return;
      }

      // Drivers: Self status toggle
      if (method === "PATCH" && pathname === "/drivers/me/status") {
        if (user.role !== "DRIVER") {
          sendJson(res, 403, { error: "Chỉ tài xế mới đổi được trạng thái sẵn sàng." });
          return;
        }
        const body = (await readJsonBody(req)) as { status?: DriverStatus };
        if (body.status !== "AVAILABLE" && body.status !== "OFFLINE") {
          sendJson(res, 400, { error: "Trạng thái không hợp lệ." });
          return;
        }
        if (body.status === "OFFLINE") {
          const check = canDriverGoOffline(countActiveRides(user.id));
          if (!check.ok) {
            sendJson(res, 400, { error: check.message, code: check.code });
            return;
          }
        }
        user.driverStatus = body.status;
        user.updatedAt = new Date().toISOString();
        broadcast({ type: "driver:changed", driverId: user.id });
        sendJson(res, 200, { driver: sanitizeUser(user) });
        return;
      }

      // Drivers: Update by admin
      const driverMatch = pathname.match(/^\/drivers\/([^/]+)$/);
      if (method === "PATCH" && driverMatch) {
        if (!isDispatcher(user)) {
          sendJson(res, 403, { error: "Không có quyền cập nhật tài xế." });
          return;
        }
        const target = store.users.find(
          (u) => u.id === driverMatch[1] && u.role === "DRIVER"
        );
        if (!target) {
          sendJson(res, 404, { error: "Không tìm thấy tài xế." });
          return;
        }
        const parsed = updateDriverSchema.safeParse(await readJsonBody(req));
        if (!parsed.success) {
          sendJson(res, 400, {
            error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ"
          });
          return;
        }
        const d = parsed.data;
        if (
          d.phone &&
          d.phone !== target.phone &&
          store.users.some((u) => u.phone === d.phone)
        ) {
          sendJson(res, 409, { error: "Số điện thoại đã được sử dụng." });
          return;
        }
        if (d.fullName !== undefined) target.fullName = d.fullName;
        if (d.phone !== undefined) target.phone = d.phone;
        if (d.licenseClass !== undefined) target.licenseClass = d.licenseClass;
        if (d.licenseNumber !== undefined) target.licenseNumber = d.licenseNumber;
        if (d.experienceYears !== undefined) target.experienceYears = d.experienceYears;
        if (d.homeArea !== undefined) target.homeArea = d.homeArea;
        if (d.isActive !== undefined) target.isActive = d.isActive;
        if (d.newPassword !== undefined) target.password = d.newPassword;
        target.updatedAt = new Date().toISOString();

        broadcast({ type: "driver:changed", driverId: target.id });
        sendJson(res, 200, { driver: sanitizeUser(target) });
        return;
      }

      // Route Presets: List
      if (method === "GET" && pathname === "/routes") {
        const includeInactive =
          url.searchParams.get("includeInactive") === "true" &&
          isDispatcher(user);
        const routes = store.routes
          .filter((r) => includeInactive || r.isActive)
          .sort((a, b) => a.name.localeCompare(b.name, "vi"));
        sendJson(res, 200, { routes });
        return;
      }

      // Route Presets: Create
      if (method === "POST" && pathname === "/routes") {
        if (!isDispatcher(user)) {
          sendJson(res, 403, { error: "Không có quyền quản lý tuyến cố định." });
          return;
        }
        const parsed = routePresetSchema.safeParse(await readJsonBody(req));
        if (!parsed.success) {
          sendJson(res, 400, {
            error: parsed.error.issues[0]?.message || "Dữ liệu tuyến không hợp lệ"
          });
          return;
        }
        const nowIso = new Date().toISOString();
        const created: RoutePreset = {
          id: `rt-${randomUUID().slice(0, 6)}`,
          name: parsed.data.name,
          serviceType: parsed.data.serviceType,
          pickupDefault: parsed.data.pickupDefault,
          dropoffDefault: parsed.data.dropoffDefault,
          vehicleType: parsed.data.vehicleType,
          transmission: parsed.data.transmission,
          defaultFare: parsed.data.defaultFare,
          isActive: parsed.data.isActive ?? true,
          createdAt: nowIso,
          updatedAt: nowIso
        };
        store.routes.push(created);
        broadcast({ type: "route:changed" });
        sendJson(res, 201, { route: created });
        return;
      }

      // Route Presets: Update / Delete
      const routeMatch = pathname.match(/^\/routes\/([^/]+)$/);
      if (routeMatch) {
        if (!isDispatcher(user)) {
          sendJson(res, 403, { error: "Không có quyền quản lý tuyến cố định." });
          return;
        }
        const idx = store.routes.findIndex((r) => r.id === routeMatch[1]);
        if (idx === -1) {
          sendJson(res, 404, { error: "Không tìm thấy tuyến cố định." });
          return;
        }

        if (method === "PATCH") {
          const parsed = routePresetSchema
            .partial()
            .safeParse(await readJsonBody(req));
          if (!parsed.success) {
            sendJson(res, 400, {
              error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ"
            });
            return;
          }
          const target = store.routes[idx];
          Object.assign(target, parsed.data, {
            updatedAt: new Date().toISOString()
          });
          broadcast({ type: "route:changed" });
          sendJson(res, 200, { route: target });
          return;
        }

        if (method === "DELETE") {
          store.routes.splice(idx, 1);
          broadcast({ type: "route:changed" });
          res.writeHead(204, { "Access-Control-Allow-Origin": "*" });
          res.end();
          return;
        }
      }

      sendJson(res, 404, { error: "Không tìm thấy đường dẫn API." });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Lỗi xử lý máy chủ demo";
      sendJson(res, 500, { error: message });
    }
  });

  server.on("close", () => {
    clearInterval(heartbeat);
    for (const c of sseClients) c.end();
    sseClients.clear();
  });

  return server;
}

const currentFile = path.resolve(fileURLToPath(import.meta.url));
const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
const isMain =
  Boolean(entryFile) &&
  (process.platform === "win32"
    ? currentFile.toLowerCase() === entryFile.toLowerCase()
    : currentFile === entryFile);

if (isMain) {
  const port = Number(process.env.DEMO_PORT || 4000);
  const server = createDemoServer();
  server.listen(port, () => {
    console.log(
      `[BookCar Demo Bridge] Running at http://localhost:${port} (SSE /events enabled)`
    );
  });
}
