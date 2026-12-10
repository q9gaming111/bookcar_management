import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDemoServer } from "../demo-server";

let server: ReturnType<typeof createDemoServer>;
let baseUrl = "";

async function api<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json"
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data =
    res.status === 204 ? ({} as T) : ((await res.json()) as T);
  return { status: res.status, data };
}

beforeAll(async () => {
  server = createDemoServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("Demo Bridge Integration & Concurrency (Designated Driver)", () => {
  it("enforces license compatibility, concurrent race-condition claim, vehicle handover notes, release, cancel, and driver creation", async () => {
    // 1. Login Admin & 3 Drivers (B2, B1, D)
    const adminLogin = await api<{ accessToken: string }>("/auth/login", {
      method: "POST",
      body: { phone: "0900000001", password: "123456" }
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.data.accessToken;

    const d1Login = await api<{ accessToken: string; user: { id: string } }>(
      "/auth/login",
      {
        method: "POST",
        body: { phone: "0900000011", password: "123456" } // B2, AVAILABLE
      }
    );
    expect(d1Login.status).toBe(200);
    const d1Token = d1Login.data.accessToken;

    const d2Login = await api<{ accessToken: string; user: { id: string } }>(
      "/auth/login",
      {
        method: "POST",
        body: { phone: "0900000012", password: "123456" } // B1, ON_TRIP
      }
    );
    expect(d2Login.status).toBe(200);
    const d2Token = d2Login.data.accessToken;

    const d3Login = await api<{ accessToken: string; user: { id: string } }>(
      "/auth/login",
      {
        method: "POST",
        body: { phone: "0900000013", password: "123456" } // D, OFFLINE
      }
    );
    expect(d3Login.status).toBe(200);
    const d3Token = d3Login.data.accessToken;

    // 2. Create MANUAL SUV_7 ride -> B1 driver must be blocked (LICENSE_INCOMPATIBLE)
    const manualPool = await api<{
      ride: { id: string; code: string; status: string; customerLicensePlate: string };
    }>("/rides", {
      method: "POST",
      token: adminToken,
      body: {
        serviceType: "AFTER_PARTY",
        customerName: "Anh Test Số Sàn",
        customerPhone: "0911223344",
        pickupAddress: "12 Lê Lợi, Q1",
        dropoffAddress: "Thảo Điền, Thủ Đức",
        vehicleType: "SUV_7",
        transmission: "MANUAL",
        customerVehicleModel: "Toyota Fortuner Đen",
        customerLicensePlate: "51g-777.88",
        fareAmount: 300000,
        paymentMethod: "CASH",
        isScheduled: false,
        dispatchMode: "POOL"
      }
    });
    expect(manualPool.status).toBe(201);
    expect(manualPool.data.ride.status).toBe("OPEN");
    expect(manualPool.data.ride.customerLicensePlate).toBe("51G-777.88");
    const poolRideId = manualPool.data.ride.id;

    // B1 driver tries to claim MANUAL ride -> 400 LICENSE_INCOMPATIBLE
    const b1ClaimManual = await api<{ code?: string }>(
      `/rides/${poolRideId}/claim`,
      {
        method: "POST",
        token: d2Token
      }
    );
    expect(b1ClaimManual.status).toBe(400);
    expect(b1ClaimManual.data.code).toBe("LICENSE_INCOMPATIBLE");

    // Admin tries to directly assign MANUAL ride to B1 driver -> 400 LICENSE_INCOMPATIBLE
    const adminAssignB1Manual = await api<{ code?: string }>(
      `/rides/${poolRideId}/assign`,
      {
        method: "POST",
        token: adminToken,
        body: { driverId: d2Login.data.user.id }
      }
    );
    expect(adminAssignB1Manual.status).toBe(400);
    expect(adminAssignB1Manual.data.code).toBe("LICENSE_INCOMPATIBLE");

    // Driver 3 (D) starts OFFLINE -> claiming should fail until AVAILABLE
    const offlineClaim = await api(`/rides/${poolRideId}/claim`, {
      method: "POST",
      token: d3Token
    });
    expect(offlineClaim.status).toBe(400);

    // Driver 3 switches AVAILABLE
    const goOnline = await api("/drivers/me/status", {
      method: "PATCH",
      token: d3Token,
      body: { status: "AVAILABLE" }
    });
    expect(goOnline.status).toBe(200);

    // 3. Create VAN_16 ride -> B2 driver blocked, D driver allowed
    const vanPool = await api<{ ride: { id: string } }>("/rides", {
      method: "POST",
      token: adminToken,
      body: {
        serviceType: "LONG_DISTANCE",
        customerName: "Công ty ABC",
        customerPhone: "0933445566",
        pickupAddress: "Quận 1",
        dropoffAddress: "Vũng Tàu",
        vehicleType: "VAN_16",
        transmission: "MANUAL",
        customerVehicleModel: "Ford Transit Trắng",
        customerLicensePlate: "51B-333.22",
        fareAmount: 1100000,
        paymentMethod: "COMPANY_ACCOUNT",
        isScheduled: false,
        dispatchMode: "POOL"
      }
    });
    expect(vanPool.status).toBe(201);

    const b2ClaimVan = await api<{ code?: string }>(
      `/rides/${vanPool.data.ride.id}/claim`,
      {
        method: "POST",
        token: d1Token
      }
    );
    expect(b2ClaimVan.status).toBe(400);
    expect(b2ClaimVan.data.code).toBe("LICENSE_INCOMPATIBLE");

    const dClaimVan = await api(`/rides/${vanPool.data.ride.id}/claim`, {
      method: "POST",
      token: d3Token
    });
    expect(dClaimVan.status).toBe(200);

    // 4. Concurrent race-condition test: Driver 1 (B2) & Driver 3 (D) claim the exact same OPEN MANUAL ride simultaneously
    const [claim1, claim3] = await Promise.all([
      api<{ ride?: { driverId: string } }>(`/rides/${poolRideId}/claim`, {
        method: "POST",
        token: d1Token
      }),
      api<{ ride?: { driverId: string } }>(`/rides/${poolRideId}/claim`, {
        method: "POST",
        token: d3Token
      })
    ]);

    const statuses = [claim1.status, claim3.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const winnerToken = claim1.status === 200 ? d1Token : d3Token;

    // 5. Winner releases ride with reason -> returns to OPEN
    const releaseNoReason = await api(`/rides/${poolRideId}/release`, {
      method: "POST",
      token: winnerToken,
      body: { reason: "" }
    });
    expect(releaseNoReason.status).toBe(400);

    const releaseOk = await api<{ ride: { status: string; driverId: string | null } }>(
      `/rides/${poolRideId}/release`,
      {
        method: "POST",
        token: winnerToken,
        body: { reason: "Bị kẹt xe ở cầu Sài Gòn" }
      }
    );
    expect(releaseOk.status).toBe(200);
    expect(releaseOk.data.ride.status).toBe("OPEN");
    expect(releaseOk.data.ride.driverId).toBeNull();

    // 6. Driver 1 claims again and walks full lifecycle with vehicle handover condition note -> COMPLETED
    const reclaim = await api(`/rides/${poolRideId}/claim`, {
      method: "POST",
      token: d1Token
    });
    expect(reclaim.status).toBe(200);

    // Invalid jump ASSIGNED -> COMPLETED must be rejected
    const badJump = await api(`/rides/${poolRideId}/status`, {
      method: "POST",
      token: d1Token,
      body: { nextStatus: "COMPLETED" }
    });
    expect(badJump.status).toBe(400);

    // ASSIGNED -> EN_ROUTE_PICKUP (driverStatus -> ON_TRIP)
    const toEnRoute = await api(`/rides/${poolRideId}/status`, {
      method: "POST",
      token: d1Token,
      body: { nextStatus: "EN_ROUTE_PICKUP" }
    });
    expect(toEnRoute.status).toBe(200);

    const d1MeOnTrip = await api<{ user: { driverStatus: string } }>("/auth/me", {
      token: d1Token
    });
    expect(d1MeOnTrip.data.user.driverStatus).toBe("ON_TRIP");

    // Cannot go OFFLINE while EN_ROUTE_PICKUP
    const blockedOffline = await api("/drivers/me/status", {
      method: "PATCH",
      token: d1Token,
      body: { status: "OFFLINE" }
    });
    expect(blockedOffline.status).toBe(400);

    // Cannot start second concurrent active ride while already EN_ROUTE_PICKUP
    const secondDirect = await api<{ ride: { id: string } }>("/rides", {
      method: "POST",
      token: adminToken,
      body: {
        serviceType: "CITY_TRIP",
        customerName: "Khách Đặt Trước",
        customerPhone: "0922334455",
        pickupAddress: "Quận 3",
        dropoffAddress: "Quận 7",
        vehicleType: "SEDAN_4",
        transmission: "AUTOMATIC",
        customerVehicleModel: "Honda Civic Trắng",
        customerLicensePlate: "51K-112.23",
        fareAmount: 220000,
        paymentMethod: "BANK_TRANSFER",
        isScheduled: true,
        scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
        dispatchMode: "DIRECT",
        driverId: d1Login.data.user.id
      }
    });
    expect(secondDirect.status).toBe(201);

    const blockedSecondStart = await api(
      `/rides/${secondDirect.data.ride.id}/status`,
      {
        method: "POST",
        token: d1Token,
        body: { nextStatus: "EN_ROUTE_PICKUP" }
      }
    );
    expect(blockedSecondStart.status).toBe(409);

    // EN_ROUTE_PICKUP -> IN_PROGRESS with vehicleConditionNote
    const toInProgress = await api<{
      ride: { status: string; vehicleConditionNote: string | null };
    }>(`/rides/${poolRideId}/status`, {
      method: "POST",
      token: d1Token,
      body: {
        nextStatus: "IN_PROGRESS",
        vehicleConditionNote: "Xe nguyên vẹn, đã chụp 4 góc xe trước khi chạy"
      }
    });
    expect(toInProgress.status).toBe(200);
    expect(toInProgress.data.ride.vehicleConditionNote).toBe(
      "Xe nguyên vẹn, đã chụp 4 góc xe trước khi chạy"
    );

    // IN_PROGRESS -> COMPLETED (driverStatus -> AVAILABLE)
    const toComplete = await api<{
      ride: {
        status: string;
        vehicleConditionNote: string | null;
        driverNote: string | null;
        events: Array<{ action: string }>;
      };
    }>(`/rides/${poolRideId}/status`, {
      method: "POST",
      token: d1Token,
      body: {
        nextStatus: "COMPLETED",
        driverNote: "Đã bàn giao chìa khóa tận tay khách và thu 300k tiền mặt"
      }
    });
    expect(toComplete.status).toBe(200);
    expect(toComplete.data.ride.status).toBe("COMPLETED");
    expect(toComplete.data.ride.vehicleConditionNote).toBe(
      "Xe nguyên vẹn, đã chụp 4 góc xe trước khi chạy"
    );
    expect(toComplete.data.ride.events.length).toBeGreaterThanOrEqual(6);

    const d1MeAvailable = await api<{ user: { driverStatus: string } }>(
      "/auth/me",
      { token: d1Token }
    );
    expect(d1MeAvailable.data.user.driverStatus).toBe("AVAILABLE");

    // 7. Admin cancels second ride with reason
    const cancelRes = await api<{ ride: { status: string; cancelReason: string } }>(
      `/rides/${secondDirect.data.ride.id}/cancel`,
      {
        method: "POST",
        token: adminToken,
        body: { reason: "Người nhà khách tới lái hộ" }
      }
    );
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.data.ride.status).toBe("CANCELLED");
    expect(cancelRes.data.ride.cancelReason).toBe("Người nhà khách tới lái hộ");

    // 8. Admin creates a new designated driver (no driver vehicle fields) and driver can log in
    const newDriverRes = await api<{
      driver: { id: string; phone: string; licenseClass: string; homeArea: string };
    }>("/drivers", {
      method: "POST",
      token: adminToken,
      body: {
        fullName: "Tài Xế Lái Hộ Mới",
        phone: "0909888777",
        password: "secret123",
        licenseClass: "B2",
        licenseNumber: "790198009999",
        experienceYears: 5,
        homeArea: "Quận 3, Phú Nhuận"
      }
    });
    expect(newDriverRes.status).toBe(201);
    expect(newDriverRes.data.driver.licenseClass).toBe("B2");
    expect(newDriverRes.data.driver.homeArea).toBe("Quận 3, Phú Nhuận");

    const newDriverLogin = await api("/auth/login", {
      method: "POST",
      body: { phone: "0909888777", password: "secret123" }
    });
    expect(newDriverLogin.status).toBe(200);
  });
});
