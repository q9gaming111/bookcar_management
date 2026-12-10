import { describe, expect, it, vi } from "vitest";
import driversEndpoint from "../../api/admin/drivers";
import {
  DEACTIVATED_BAN_DURATION,
  handleAdminDriversRequest,
  type AdminSupabaseLike
} from "../drivers-handler";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const DISPATCHER_ID = "22222222-2222-4222-8222-222222222222";
const DRIVER_ID = "33333333-3333-4333-8333-333333333333";
const INACTIVE_ADMIN_ID = "44444444-4444-4444-8444-444444444444";

const PROFILES: Record<string, { id: string; role: string; is_active: boolean }> = {
  [ADMIN_ID]: { id: ADMIN_ID, role: "ADMIN", is_active: true },
  [DISPATCHER_ID]: { id: DISPATCHER_ID, role: "DISPATCHER", is_active: true },
  [DRIVER_ID]: { id: DRIVER_ID, role: "DRIVER", is_active: true },
  [INACTIVE_ADMIN_ID]: { id: INACTIVE_ADMIN_ID, role: "ADMIN", is_active: false }
};

const TOKENS: Record<string, string> = {
  "admin-token": ADMIN_ID,
  "dispatcher-token": DISPATCHER_ID,
  "driver-token": DRIVER_ID,
  "inactive-admin-token": INACTIVE_ADMIN_ID
};

function makeMockClient(
  overrides: Partial<AdminSupabaseLike> = {}
): AdminSupabaseLike {
  return {
    auth: {
      getUser: vi.fn(async (token: string) => {
        const id = TOKENS[token];
        if (id) return { data: { user: { id } }, error: null };
        return { data: { user: null }, error: { message: "Invalid JWT" } };
      }),
      admin: {
        createUser: vi.fn(async ({ email }) => ({
          data: { user: { id: `new-${email}` } },
          error: null
        })),
        updateUserById: vi.fn(async () => ({ error: null })),
        deleteUser: vi.fn(async () => ({}))
      }
    },
    getProfileById: vi.fn(async (id: string) => PROFILES[id] ?? null),
    insertDriverProfile: vi.fn(async (row) => ({ data: row, error: null })),
    updateDriverProfile: vi.fn(async (id, updates) => ({
      data: { id, ...updates },
      error: null
    })),
    ...overrides
  };
}

describe("Vercel API /api/admin/drivers handler (designated driver)", () => {
  it("returns an uncacheable response when authorization is missing", async () => {
    const response = await driversEndpoint.fetch(new Request("https://example.com/api/admin/drivers", {
      method: "POST",
      body: "{}"
    }));

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects non POST/PATCH methods with 405", async () => {
    const client = makeMockClient();
    const res = await handleAdminDriversRequest(
      { method: "GET", authorization: "Bearer admin-token", body: {} },
      client
    );
    expect(res.status).toBe(405);
  });

  it("rejects missing or invalid bearer token with 401", async () => {
    const client = makeMockClient();
    const res1 = await handleAdminDriversRequest(
      { method: "POST", body: {} },
      client
    );
    expect(res1.status).toBe(401);

    const res2 = await handleAdminDriversRequest(
      { method: "POST", authorization: "Bearer bad-token", body: {} },
      client
    );
    expect(res2.status).toBe(401);
  });

  it("rejects DRIVER callers and deactivated ADMIN callers with 403", async () => {
    const client = makeMockClient();
    const res = await handleAdminDriversRequest(
      { method: "POST", authorization: "Bearer driver-token", body: {} },
      client
    );
    expect(res.status).toBe(403);

    const res2 = await handleAdminDriversRequest(
      {
        method: "PATCH",
        authorization: "Bearer inactive-admin-token",
        body: { id: DRIVER_ID, newPassword: "newpassword99" }
      },
      client
    );
    expect(res2.status).toBe(403);
    expect(client.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("rejects invalid create payloads & invalid licenseClass with 400", async () => {
    const client = makeMockClient();
    const res1 = await handleAdminDriversRequest(
      {
        method: "POST",
        authorization: "Bearer admin-token",
        body: { fullName: "A", phone: "invalid", password: "123" }
      },
      client
    );
    expect(res1.status).toBe(400);

    const res2 = await handleAdminDriversRequest(
      {
        method: "POST",
        authorization: "Bearer admin-token",
        body: {
          fullName: "Nguyễn Văn Tài",
          phone: "0909111222",
          password: "password123",
          licenseClass: "A2"
        }
      },
      client
    );
    expect(res2.status).toBe(400);
  });

  it("creates designated driver via Supabase admin API and inserts license profile on POST", async () => {
    const client = makeMockClient();
    const res = await handleAdminDriversRequest(
      {
        method: "POST",
        authorization: "Bearer admin-token",
        body: {
          fullName: "Nguyễn Văn Tài",
          phone: "+84 909 111 222",
          password: "password123",
          licenseClass: "B2",
          licenseNumber: "790192004512",
          experienceYears: 5,
          homeArea: "Quận 1, Bình Thạnh"
        }
      },
      client
    );

    expect(res.status).toBe(201);
    expect(client.auth.admin.createUser).toHaveBeenCalledWith({
      email: "0909111222@bookcar.internal",
      password: "password123",
      email_confirm: true
    });
    expect(res.body.driver).toMatchObject({
      phone: "0909111222",
      role: "DRIVER",
      license_class: "B2",
      license_number: "790192004512",
      experience_years: 5,
      home_area: "Quận 1, Bình Thạnh"
    });
  });

  it("updates driver profile, resets password and bans the auth user on deactivation (PATCH)", async () => {
    const client = makeMockClient();
    const res = await handleAdminDriversRequest(
      {
        method: "PATCH",
        authorization: "Bearer admin-token",
        body: {
          id: DRIVER_ID,
          licenseClass: "D",
          experienceYears: 8,
          homeArea: "Quận 7, Nhà Bè",
          isActive: false,
          newPassword: "newpassword99"
        }
      },
      client
    );

    expect(res.status).toBe(200);
    expect(client.auth.admin.updateUserById).toHaveBeenCalledWith(DRIVER_ID, {
      password: "newpassword99",
      ban_duration: DEACTIVATED_BAN_DURATION
    });
    expect(client.updateDriverProfile).toHaveBeenCalledWith(DRIVER_ID, {
      license_class: "D",
      experience_years: 8,
      home_area: "Quận 7, Nhà Bè"
    });
    expect(client.updateDriverProfile).toHaveBeenNthCalledWith(1, DRIVER_ID, { is_active: false });
    expect(vi.mocked(client.updateDriverProfile).mock.invocationCallOrder[0])
      .toBeLessThan(vi.mocked(client.auth.admin.updateUserById).mock.invocationCallOrder[0]);
  });

  it("lifts the auth ban when a driver is re-activated (PATCH)", async () => {
    const client = makeMockClient();
    const res = await handleAdminDriversRequest(
      {
        method: "PATCH",
        authorization: "Bearer admin-token",
        body: { id: DRIVER_ID, isActive: true }
      },
      client
    );
    expect(res.status).toBe(200);
    expect(client.auth.admin.updateUserById).toHaveBeenCalledWith(DRIVER_ID, {
      ban_duration: "none"
    });
  });

  it("blocks PATCH on ADMIN / DISPATCHER accounts before any auth mutation (no account takeover)", async () => {
    const client = makeMockClient();
    for (const targetId of [ADMIN_ID, DISPATCHER_ID]) {
      const res = await handleAdminDriversRequest(
        {
          method: "PATCH",
          authorization: "Bearer dispatcher-token",
          body: {
            id: targetId,
            phone: "0909999888",
            newPassword: "attacker-pass-123"
          }
        },
        client
      );
      expect(res.status).toBe(404);
    }
    expect(client.auth.admin.updateUserById).not.toHaveBeenCalled();
    expect(client.updateDriverProfile).not.toHaveBeenCalled();
  });

  it("rejects PATCH with unknown or malformed driver id", async () => {
    const client = makeMockClient();
    const res1 = await handleAdminDriversRequest(
      {
        method: "PATCH",
        authorization: "Bearer admin-token",
        body: { id: "driver-1", newPassword: "newpassword99" }
      },
      client
    );
    expect(res1.status).toBe(400);

    const res2 = await handleAdminDriversRequest(
      {
        method: "PATCH",
        authorization: "Bearer admin-token",
        body: {
          id: "55555555-5555-4555-8555-555555555555",
          newPassword: "newpassword99"
        }
      },
      client
    );
    expect(res2.status).toBe(404);
    expect(client.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
});
