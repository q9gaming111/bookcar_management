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

describe("Demo Bridge Integration & Concurrency", () => {
  it("supports admin create POOL/DIRECT rides, concurrent race-condition claim, lifecycle, release, and cancel", async () => {
    // 1. Login Admin & 2 Drivers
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
        body: { phone: "0900000011", password: "123456" }
      }
    );
    expect(d1Login.status).toBe(200);
    const d1Token = d1Login.data.accessToken;

    const d3Login = await api<{ accessToken: string; user: { id: string } }>(
      "/auth/login",
      {
        method: "POST",
        body: { phone: "0900000013", password: "123456" }
      }
    );
    expect(d3Login.status).toBe(200);
    const d3Token = d3Login.data.accessToken;

    // Driver 3 starts OFFLINE -> claiming should fail until AVAILABLE
    const createdPool = await api<{ ride: { id: string; code: string; status: string } }>(
      "/rides",
      {
        method: "POST",
        token: adminToken,
        body: {
          customerName: "Chị Test Tranh Chấp",
          customerPhone: "0911223344",
          pickupAddress: "12 Lê Lợi, Q1",
          dropoffAddress: "Sân bay TSN",
          vehicleType: "SEDAN_4",
          fareAmount: 260000,
          paymentMethod: "CASH",
          isScheduled: false,
          dispatchMode: "POOL"
        }
      }
    );
    expect(createdPool.status).toBe(201);
    expect(createdPool.data.ride.status).toBe("OPEN");
    const poolRideId = createdPool.data.ride.id;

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

    // 2. Concurrent race-condition test: Driver 1 & Driver 3 claim the exact same OPEN ride simultaneously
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

    // 3. Winner releases ride with reason -> returns to OPEN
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

    // 4. Driver 1 claims again and walks full lifecycle to COMPLETED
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
        customerName: "Khách Đặt Trước",
        customerPhone: "0922334455",
        pickupAddress: "Quận 3",
        dropoffAddress: "Quận 7",
        vehicleType: "SEDAN_4",
        fareAmount: 180000,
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

    // EN_ROUTE_PICKUP -> IN_PROGRESS -> COMPLETED (driverStatus -> AVAILABLE)
    expect(
      (
        await api(`/rides/${poolRideId}/status`, {
          method: "POST",
          token: d1Token,
          body: { nextStatus: "IN_PROGRESS" }
        })
      ).status
    ).toBe(200);

    const toComplete = await api<{
      ride: { status: string; events: Array<{ action: string }> };
    }>(`/rides/${poolRideId}/status`, {
      method: "POST",
      token: d1Token,
      body: { nextStatus: "COMPLETED", driverNote: "Đã thu đủ 260k tiền mặt" }
    });
    expect(toComplete.status).toBe(200);
    expect(toComplete.data.ride.status).toBe("COMPLETED");
    expect(toComplete.data.ride.events.length).toBeGreaterThanOrEqual(6);

    const d1MeAvailable = await api<{ user: { driverStatus: string } }>(
      "/auth/me",
      { token: d1Token }
    );
    expect(d1MeAvailable.data.user.driverStatus).toBe("AVAILABLE");

    // 5. Admin cancels second ride with reason
    const cancelRes = await api<{ ride: { status: string; cancelReason: string } }>(
      `/rides/${secondDirect.data.ride.id}/cancel`,
      {
        method: "POST",
        token: adminToken,
        body: { reason: "Khách đổi lịch bay" }
      }
    );
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.data.ride.status).toBe("CANCELLED");
    expect(cancelRes.data.ride.cancelReason).toBe("Khách đổi lịch bay");

    // 6. Admin creates a new driver and new driver can log in
    const newDriverRes = await api<{ driver: { id: string; phone: string } }>(
      "/drivers",
      {
        method: "POST",
        token: adminToken,
        body: {
          fullName: "Tài Xế Mới",
          phone: "0909888777",
          password: "secret123",
          vehicleType: "SEDAN_4",
          vehicleModel: "Hyundai Accent",
          licensePlate: "51h-999.88"
        }
      }
    );
    expect(newDriverRes.status).toBe(201);
    const newDriverLogin = await api("/auth/login", {
      method: "POST",
      body: { phone: "0909888777", password: "secret123" }
    });
    expect(newDriverLogin.status).toBe(200);
  });
});
