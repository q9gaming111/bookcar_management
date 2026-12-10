import { describe, expect, it, vi } from "vitest";
import {
  handleAdminDriversRequest,
  type AdminSupabaseLike
} from "../_handler";

function makeMockClient(
  overrides: Partial<AdminSupabaseLike> = {}
): AdminSupabaseLike {
  return {
    auth: {
      getUser: vi.fn(async (token: string) => {
        if (token === "admin-token") {
          return { data: { user: { id: "admin-1" } }, error: null };
        }
        if (token === "driver-token") {
          return { data: { user: { id: "driver-1" } }, error: null };
        }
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
    getProfileById: vi.fn(async (id: string) => {
      if (id === "admin-1") {
        return { id: "admin-1", role: "ADMIN", is_active: true };
      }
      if (id === "driver-1") {
        return { id: "driver-1", role: "DRIVER", is_active: true };
      }
      return null;
    }),
    insertDriverProfile: vi.fn(async (row) => ({ data: row, error: null })),
    updateDriverProfile: vi.fn(async (id, updates) => ({
      data: { id, ...updates },
      error: null
    })),
    ...overrides
  };
}

describe("Vercel API /api/admin/drivers handler (designated driver)", () => {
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

  it("rejects DRIVER callers with 403", async () => {
    const client = makeMockClient();
    const res = await handleAdminDriversRequest(
      { method: "POST", authorization: "Bearer driver-token", body: {} },
      client
    );
    expect(res.status).toBe(403);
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

  it("updates driver license/area profile and resets password on PATCH", async () => {
    const client = makeMockClient();
    const res = await handleAdminDriversRequest(
      {
        method: "PATCH",
        authorization: "Bearer admin-token",
        body: {
          id: "driver-1",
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
    expect(client.auth.admin.updateUserById).toHaveBeenCalledWith("driver-1", {
      password: "newpassword99"
    });
    expect(client.updateDriverProfile).toHaveBeenCalledWith("driver-1", {
      license_class: "D",
      experience_years: 8,
      home_area: "Quận 7, Nhà Bè",
      is_active: false
    });
  });
});
