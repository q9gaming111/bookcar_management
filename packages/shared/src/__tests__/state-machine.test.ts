import { describe, expect, it } from "vitest";
import {
  canDriverClaimRide,
  canDriverGoOffline,
  canDriverOperateVehicle,
  canDriverReleaseRide,
  canDriverStartPickup,
  canTransitionRideStatus,
  computeDriverStatusAfterRideChange,
  createDriverSchema,
  createRepository,
  createRideSchema,
  formatRideTime,
  formatVnd,
  getNextDriverAction,
  normalizePhone,
  phoneToInternalEmail
} from "../index";

describe("phone-auth utilities", () => {
  it("normalizes Vietnamese phone formats and maps to internal email", () => {
    expect(normalizePhone("090 123 4567")).toBe("0901234567");
    expect(normalizePhone("+84 90-123.4567")).toBe("0901234567");
    expect(normalizePhone("84901234567")).toBe("0901234567");
    expect(phoneToInternalEmail("+84 900 000 011")).toBe(
      "0900000011@bookcar.internal"
    );
  });
});

describe("formatters", () => {
  it("formats VND currency cleanly", () => {
    expect(formatVnd(250000)).toBe("250.000 đ");
    expect(formatVnd(1200000)).toBe("1.200.000 đ");
  });

  it("formats immediate vs scheduled ride times", () => {
    const now = new Date("2026-12-09T09:00:00");
    expect(formatRideTime(null, false, now)).toBe("Đi ngay");
    expect(formatRideTime("2026-12-09T14:30:00", true, now)).toBe(
      "Hôm nay 14:30"
    );
    expect(formatRideTime("2026-12-10T06:00:00", true, now)).toBe(
      "Ngày mai 06:00"
    );
    expect(formatRideTime("2026-12-15T08:15:00", true, now)).toBe(
      "15/12 08:15"
    );
  });
});

describe("license compatibility (designated driver)", () => {
  it("enforces Vietnamese license classes against customer vehicle type & transmission", () => {
    // Missing license
    expect(canDriverOperateVehicle(null, "SEDAN_4", "AUTOMATIC").code).toBe(
      "LICENSE_INCOMPATIBLE"
    );

    // B1: AUTOMATIC 4/7 seats only
    expect(canDriverOperateVehicle("B1", "SEDAN_4", "AUTOMATIC").ok).toBe(true);
    expect(canDriverOperateVehicle("B1", "SUV_7", "AUTOMATIC").ok).toBe(true);
    expect(canDriverOperateVehicle("B1", "SEDAN_4", "MANUAL").code).toBe(
      "LICENSE_INCOMPATIBLE"
    );
    expect(canDriverOperateVehicle("B1", "VAN_16", "AUTOMATIC").code).toBe(
      "LICENSE_INCOMPATIBLE"
    );

    // B2 & C: AUTOMATIC + MANUAL 4/7 seats, no 16-seat
    expect(canDriverOperateVehicle("B2", "SEDAN_4", "MANUAL").ok).toBe(true);
    expect(canDriverOperateVehicle("B2", "SUV_7", "MANUAL").ok).toBe(true);
    expect(canDriverOperateVehicle("B2", "VAN_16", "AUTOMATIC").code).toBe(
      "LICENSE_INCOMPATIBLE"
    );
    expect(canDriverOperateVehicle("C", "SUV_7", "MANUAL").ok).toBe(true);
    expect(canDriverOperateVehicle("C", "VAN_16", "MANUAL").code).toBe(
      "LICENSE_INCOMPATIBLE"
    );

    // D: all vehicle sizes & transmissions
    expect(canDriverOperateVehicle("D", "SEDAN_4", "AUTOMATIC").ok).toBe(true);
    expect(canDriverOperateVehicle("D", "SUV_7", "MANUAL").ok).toBe(true);
    expect(canDriverOperateVehicle("D", "VAN_16", "MANUAL").ok).toBe(true);
    expect(canDriverOperateVehicle("D", "VAN_16", "AUTOMATIC").ok).toBe(true);
  });
});

describe("ride state machine & rules", () => {
  it("allows only strict linear status transitions", () => {
    expect(canTransitionRideStatus("ASSIGNED", "EN_ROUTE_PICKUP")).toBe(true);
    expect(canTransitionRideStatus("EN_ROUTE_PICKUP", "IN_PROGRESS")).toBe(
      true
    );
    expect(canTransitionRideStatus("IN_PROGRESS", "COMPLETED")).toBe(true);

    // Invalid skips & reversals
    expect(canTransitionRideStatus("OPEN", "COMPLETED")).toBe(false);
    expect(canTransitionRideStatus("OPEN", "EN_ROUTE_PICKUP")).toBe(false);
    expect(canTransitionRideStatus("ASSIGNED", "IN_PROGRESS")).toBe(false);
    expect(canTransitionRideStatus("ASSIGNED", "COMPLETED")).toBe(false);
    expect(canTransitionRideStatus("COMPLETED", "IN_PROGRESS")).toBe(false);
    expect(canTransitionRideStatus("CANCELLED", "ASSIGNED")).toBe(false);
  });

  it("returns next driver CTA for actionable states", () => {
    expect(getNextDriverAction("ASSIGNED")?.nextStatus).toBe("EN_ROUTE_PICKUP");
    expect(getNextDriverAction("EN_ROUTE_PICKUP")?.nextStatus).toBe(
      "IN_PROGRESS"
    );
    expect(getNextDriverAction("IN_PROGRESS")?.nextStatus).toBe("COMPLETED");
    expect(getNextDriverAction("OPEN")).toBeNull();
    expect(getNextDriverAction("COMPLETED")).toBeNull();
  });

  it("enforces claim guards for availability, open status, and license compatibility", () => {
    const b2Driver = {
      id: "d1",
      role: "DRIVER" as const,
      isActive: true,
      driverStatus: "AVAILABLE" as const,
      licenseClass: "B2" as const
    };
    const b1Driver = { ...b2Driver, licenseClass: "B1" as const };
    const offlineDriver = { ...b2Driver, driverStatus: "OFFLINE" as const };

    expect(
      canDriverClaimRide(b2Driver, {
        status: "OPEN",
        driverId: null,
        vehicleType: "SUV_7",
        transmission: "MANUAL"
      }).ok
    ).toBe(true);

    expect(
      canDriverClaimRide(b1Driver, {
        status: "OPEN",
        driverId: null,
        vehicleType: "SUV_7",
        transmission: "MANUAL"
      }).code
    ).toBe("LICENSE_INCOMPATIBLE");

    expect(
      canDriverClaimRide(b2Driver, {
        status: "OPEN",
        driverId: null,
        vehicleType: "VAN_16",
        transmission: "AUTOMATIC"
      }).code
    ).toBe("LICENSE_INCOMPATIBLE");

    expect(
      canDriverClaimRide(offlineDriver, {
        status: "OPEN",
        driverId: null,
        vehicleType: "SEDAN_4",
        transmission: "AUTOMATIC"
      }).code
    ).toBe("DRIVER_OFFLINE");

    expect(
      canDriverClaimRide(b2Driver, {
        status: "ASSIGNED",
        driverId: "d2",
        vehicleType: "SEDAN_4",
        transmission: "AUTOMATIC"
      }).code
    ).toBe("RIDE_ALREADY_TAKEN");
  });

  it("enforces max 1 active execution ride and offline protection", () => {
    expect(canDriverStartPickup(0).ok).toBe(true);
    expect(canDriverStartPickup(1).code).toBe("DRIVER_BUSY");

    expect(canDriverGoOffline(0).ok).toBe(true);
    expect(canDriverGoOffline(1).code).toBe("DRIVER_HAS_ACTIVE_RIDE");
  });

  it("allows driver release only when ASSIGNED to that driver", () => {
    expect(
      canDriverReleaseRide("d1", { status: "ASSIGNED", driverId: "d1" }).ok
    ).toBe(true);
    expect(
      canDriverReleaseRide("d1", { status: "EN_ROUTE_PICKUP", driverId: "d1" })
        .ok
    ).toBe(false);
    expect(
      canDriverReleaseRide("d1", { status: "ASSIGNED", driverId: "d2" }).code
    ).toBe("FORBIDDEN");
  });

  it("synchronizes driverStatus cleanly after ride changes", () => {
    expect(computeDriverStatusAfterRideChange("AVAILABLE", 1)).toBe("ON_TRIP");
    expect(computeDriverStatusAfterRideChange("ON_TRIP", 0)).toBe("AVAILABLE");
    expect(computeDriverStatusAfterRideChange("OFFLINE", 0)).toBe("OFFLINE");
  });
});

describe("validators", () => {
  it("validates createRideSchema with customer vehicle metadata & defaults", () => {
    const missingSchedule = createRideSchema.safeParse({
      serviceType: "AFTER_PARTY",
      customerName: "Anh Nam",
      customerPhone: "0901234567",
      pickupAddress: "Quận 1",
      dropoffAddress: "Thủ Đức",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      fareAmount: 250000,
      paymentMethod: "CASH",
      isScheduled: true,
      scheduledAt: null,
      dispatchMode: "POOL"
    });
    expect(missingSchedule.success).toBe(false);

    const missingDriver = createRideSchema.safeParse({
      serviceType: "CITY_TRIP",
      customerName: "Anh Nam",
      customerPhone: "0901234567",
      pickupAddress: "Quận 1",
      dropoffAddress: "Quận 7",
      vehicleType: "SEDAN_4",
      transmission: "AUTOMATIC",
      fareAmount: 250000,
      paymentMethod: "CASH",
      isScheduled: false,
      dispatchMode: "DIRECT",
      driverId: null
    });
    expect(missingDriver.success).toBe(false);

    const validPool = createRideSchema.safeParse({
      serviceType: "AFTER_PARTY",
      customerName: "Anh Nam",
      customerPhone: "+84 901 234 567",
      pickupAddress: "25 Nguyễn Huệ, Q1",
      dropoffAddress: "Masteri Thảo Điền",
      vehicleType: "SEDAN_4",
      transmission: "MANUAL",
      customerVehicleModel: "Mazda 3 Đỏ",
      customerLicensePlate: "51k-888.68",
      fareAmount: 250000,
      paymentMethod: "CASH",
      isScheduled: false,
      dispatchMode: "POOL"
    });
    expect(validPool.success).toBe(true);
    if (validPool.success) {
      expect(validPool.data.customerPhone).toBe("0901234567");
      expect(validPool.data.customerLicensePlate).toBe("51K-888.68");
      expect(validPool.data.transmission).toBe("MANUAL");
    }
  });

  it("validates createDriverSchema without driver-owned vehicle fields", () => {
    const valid = createDriverSchema.safeParse({
      fullName: "Nguyễn Văn Tài",
      phone: "0909123456",
      password: "password123",
      licenseClass: "B2",
      licenseNumber: "790192004512",
      experienceYears: "5",
      homeArea: "Quận 1, Bình Thạnh"
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.experienceYears).toBe(5);
      expect(valid.data.licenseClass).toBe("B2");
    }

    const invalidLicense = createDriverSchema.safeParse({
      fullName: "Nguyễn Văn Tài",
      phone: "0909123456",
      password: "password123",
      licenseClass: "A1"
    });
    expect(invalidLicense.success).toBe(false);
  });
});

describe("createRepository", () => {
  it("returns safe UnconfiguredRepository without mock data when Supabase env is missing", async () => {
    const repo = createRepository({});
    expect(repo.isConfigured).toBe(false);
    expect(await repo.getSession()).toBeNull();
    expect(await repo.listRides()).toEqual([]);
    expect(await repo.listDrivers()).toEqual([]);
    expect(await repo.listRoutePresets()).toEqual([]);

    const statuses: string[] = [];
    const unsub = repo.subscribe(
      () => {},
      (status) => statuses.push(status)
    );
    expect(statuses).toEqual(["disconnected"]);
    unsub();

    await expect(
      repo.signInWithPhone("0901234567", "password123")
    ).rejects.toThrow("Chưa cấu hình kết nối Supabase");
  });
});
