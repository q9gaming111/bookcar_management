import { describe, expect, it } from "vitest";
import {
  canDriverClaimRide,
  canDriverGoOffline,
  canDriverReleaseRide,
  canDriverStartPickup,
  canTransitionRideStatus,
  computeDriverStatusAfterRideChange,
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

  it("enforces claim guards for driver availability and open ride status", () => {
    const onlineDriver = {
      id: "d1",
      role: "DRIVER" as const,
      isActive: true,
      driverStatus: "AVAILABLE" as const
    };
    const offlineDriver = { ...onlineDriver, driverStatus: "OFFLINE" as const };

    expect(
      canDriverClaimRide(onlineDriver, { status: "OPEN", driverId: null }).ok
    ).toBe(true);
    expect(
      canDriverClaimRide(offlineDriver, { status: "OPEN", driverId: null }).code
    ).toBe("DRIVER_OFFLINE");
    expect(
      canDriverClaimRide(onlineDriver, { status: "ASSIGNED", driverId: "d2" })
        .code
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
  it("validates createRideSchema requirements for scheduled and direct rides", () => {
    const missingSchedule = createRideSchema.safeParse({
      customerName: "Anh Nam",
      customerPhone: "0901234567",
      pickupAddress: "Quận 1",
      dropoffAddress: "Sân bay TSN",
      vehicleType: "SEDAN_4",
      fareAmount: 250000,
      paymentMethod: "CASH",
      isScheduled: true,
      scheduledAt: null,
      dispatchMode: "POOL"
    });
    expect(missingSchedule.success).toBe(false);

    const missingDriver = createRideSchema.safeParse({
      customerName: "Anh Nam",
      customerPhone: "0901234567",
      pickupAddress: "Quận 1",
      dropoffAddress: "Sân bay TSN",
      vehicleType: "SEDAN_4",
      fareAmount: 250000,
      paymentMethod: "CASH",
      isScheduled: false,
      dispatchMode: "DIRECT",
      driverId: null
    });
    expect(missingDriver.success).toBe(false);

    const validPool = createRideSchema.safeParse({
      customerName: "Anh Nam",
      customerPhone: "+84 901 234 567",
      pickupAddress: "25 Nguyễn Huệ, Q1",
      dropoffAddress: "Sân bay TSN",
      vehicleType: "SEDAN_4",
      fareAmount: 250000,
      paymentMethod: "CASH",
      isScheduled: false,
      dispatchMode: "POOL"
    });
    expect(validPool.success).toBe(true);
    if (validPool.success) {
      expect(validPool.data.customerPhone).toBe("0901234567");
    }
  });
});
