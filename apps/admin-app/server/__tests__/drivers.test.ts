import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const DRIVER_2_ID = "66666666-6666-4666-8666-66666666abcd";
const DELETED_ADMIN_ID = "77777777-7777-4777-8777-777777777777";
const DELETED_DRIVER_ID = "88888888-8888-4888-8888-888888888888";
const DELETED_AT = "2026-12-24T01:00:00.000Z";
const CCCD_URL = "https://drive.example.com/cccd/1?view=front";

type CallerProfile = NonNullable<
  Awaited<ReturnType<AdminSupabaseLike["getProfileById"]>>
>;

const profile = (
  id: string,
  role: string,
  overrides: Partial<CallerProfile> = {}
): CallerProfile => ({ id, role, is_active: true, deleted_at: null, ...overrides });

const PROFILES: Record<string, CallerProfile> = {
  [ADMIN_ID]: profile(ADMIN_ID, "ADMIN"),
  [DISPATCHER_ID]: profile(DISPATCHER_ID, "DISPATCHER"),
  [DRIVER_ID]: profile(DRIVER_ID, "DRIVER"),
  [INACTIVE_ADMIN_ID]: profile(INACTIVE_ADMIN_ID, "ADMIN", { is_active: false }),
  // is_active stays true to isolate the deleted_at check.
  [DELETED_ADMIN_ID]: profile(DELETED_ADMIN_ID, "ADMIN", { deleted_at: DELETED_AT }),
  [DELETED_DRIVER_ID]: profile(DELETED_DRIVER_ID, "DRIVER", { deleted_at: DELETED_AT })
};

const TOKENS: Record<string, string> = {
  "admin-token": ADMIN_ID,
  "dispatcher-token": DISPATCHER_ID,
  "driver-token": DRIVER_ID,
  "inactive-admin-token": INACTIVE_ADMIN_ID,
  "deleted-admin-token": DELETED_ADMIN_ID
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
    softDeleteDrivers: vi.fn(async (ids: string[]) => ({
      data: ids.map((id) => ({
        deleted_driver_id: id,
        previous_is_active: true,
        previous_driver_status: "AVAILABLE"
      })),
      error: null
    })),
    restoreDriverProfile: vi.fn(async () => ({ error: null })),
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

  it("rejects unsupported methods with 405", async () => {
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

const send = (
  client: AdminSupabaseLike,
  method: string,
  body: unknown,
  token = "admin-token"
) =>
  handleAdminDriversRequest(
    { method, authorization: `Bearer ${token}`, body },
    client
  );

const uuid = (n: number) =>
  `99999999-9999-4999-8999-${String(n).padStart(12, "0")}`;

describe("cccdUrl on POST / PATCH", () => {
  const newDriver = {
    fullName: "Nguyễn Văn Tài",
    phone: "0909111222",
    password: "password123",
    licenseClass: "B2"
  };
  const INVALID_URLS = [
    "javascript:alert(1)",
    "data:text/html,x",
    "ftp://example.com/a",
    "http:example.com",
    "not a url",
    "https://",
    `https://example.com/${"a".repeat(2048)}`,
    123
  ];

  it.each([
    [`  ${CCCD_URL} `, CCCD_URL],
    ["http://example.com/a", "http://example.com/a"],
    ["", null],
    ["   ", null],
    [null, null],
    [undefined, null]
  ])("POST stores %j as %j", async (cccdUrl, stored) => {
    const client = makeMockClient();
    const res = await send(client, "POST", { ...newDriver, cccdUrl });
    expect(res.status).toBe(201);
    expect(client.insertDriverProfile).toHaveBeenCalledWith(
      expect.objectContaining({ cccd_url: stored })
    );
  });

  it.each(INVALID_URLS)("rejects %j before any write", async (cccdUrl) => {
    const client = makeMockClient();
    const created = await send(client, "POST", { ...newDriver, cccdUrl });
    const updated = await send(client, "PATCH", { id: DRIVER_ID, cccdUrl });
    for (const res of [created, updated]) {
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/^Link CCCD/);
    }
    expect(client.auth.admin.createUser).not.toHaveBeenCalled();
    expect(client.updateDriverProfile).not.toHaveBeenCalled();
  });

  it.each([
    [CCCD_URL, CCCD_URL],
    ["", null],
    [null, null]
  ])("PATCH stores %j as %j", async (cccdUrl, stored) => {
    const client = makeMockClient();
    const res = await send(client, "PATCH", { id: DRIVER_ID, cccdUrl });
    expect(res.status).toBe(200);
    expect(client.updateDriverProfile).toHaveBeenCalledWith(DRIVER_ID, {
      cccd_url: stored
    });
  });

  it("PATCH keeps the stored link when cccdUrl is not sent", async () => {
    const client = makeMockClient();
    await send(client, "PATCH", { id: DRIVER_ID, isActive: true });
    expect(client.updateDriverProfile).toHaveBeenCalledTimes(1);
    expect(client.updateDriverProfile).toHaveBeenCalledWith(DRIVER_ID, {
      is_active: true
    });
  });

  it("PATCH returns 404 for a soft-deleted driver before any mutation", async () => {
    const client = makeMockClient();
    const res = await send(client, "PATCH", {
      id: DELETED_DRIVER_ID,
      isActive: true,
      cccdUrl: CCCD_URL
    });
    expect(res.status).toBe(404);
    expect(client.auth.admin.updateUserById).not.toHaveBeenCalled();
    expect(client.updateDriverProfile).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/admin/drivers", () => {
  const rpcError = (message: string, extra: { code?: string; details?: string } = {}) =>
    vi.fn(async () => ({ data: null, error: { code: "P0001", message, ...extra } }));

  it.each(["admin-token", "dispatcher-token"])(
    "soft-deletes one driver, then releases the email and bans the login (%s)",
    async (token) => {
      const client = makeMockClient();
      const res = await send(client, "DELETE", { ids: [DRIVER_ID] }, token);
      expect(res).toEqual({
        status: 200,
        body: { deletedIds: [DRIVER_ID], failed: [] }
      });
      expect(client.softDeleteDrivers).toHaveBeenCalledWith([DRIVER_ID]);
      expect(client.auth.admin.updateUserById).toHaveBeenCalledWith(DRIVER_ID, {
        email: `${DRIVER_ID}.deleted@bookcar.internal`,
        ban_duration: DEACTIVATED_BAN_DURATION
      });
      expect(vi.mocked(client.softDeleteDrivers).mock.invocationCallOrder[0])
        .toBeLessThan(vi.mocked(client.auth.admin.updateUserById).mock.invocationCallOrder[0]);
      expect(client.restoreDriverProfile).not.toHaveBeenCalled();
      expect(client.auth.admin.deleteUser).not.toHaveBeenCalled();
    }
  );

  it("deduplicates ids, ignoring case and surrounding spaces", async () => {
    const client = makeMockClient();
    const res = await send(client, "DELETE", {
      ids: [DRIVER_ID, DRIVER_2_ID, DRIVER_ID, ` ${DRIVER_2_ID.toUpperCase()} `]
    });
    expect(client.softDeleteDrivers).toHaveBeenCalledWith([DRIVER_ID, DRIVER_2_ID]);
    expect(res.body.deletedIds).toEqual([DRIVER_ID, DRIVER_2_ID]);
  });

  it("accepts 100 ids and processes every one", async () => {
    const client = makeMockClient();
    const ids = Array.from({ length: 100 }, (_, i) => uuid(i));
    const res = await send(client, "DELETE", { ids });
    expect(res.body).toEqual({ deletedIds: ids, failed: [] });
    expect(client.auth.admin.updateUserById).toHaveBeenCalledTimes(100);
  });

  it.each([
    ["no body", undefined],
    ["null body", null],
    ["missing ids", {}],
    ["ids not an array", { ids: DRIVER_ID }],
    ["empty ids", { ids: [] }],
    ["malformed id", { ids: [DRIVER_ID, "driver-1"] }],
    ["non-string id", { ids: [1] }],
    ["101 ids", { ids: Array.from({ length: 101 }, (_, i) => uuid(i)) }]
  ])("rejects %s with a Vietnamese 400", async (_name, body) => {
    const client = makeMockClient();
    const res = await send(client, "DELETE", body);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/tài xế/);
    expect(client.softDeleteDrivers).not.toHaveBeenCalled();
  });

  it.each([
    ["bad-token", 401],
    ["", 401],
    ["driver-token", 403],
    ["inactive-admin-token", 403],
    ["deleted-admin-token", 403]
  ])("rejects caller %j with %i before deleting", async (token, status) => {
    const client = makeMockClient();
    const res = await send(client, "DELETE", { ids: [DRIVER_ID] }, token);
    expect(res.status).toBe(status);
    expect(client.softDeleteDrivers).not.toHaveBeenCalled();
  });

  it("returns 404 when the RPC finds an unknown, non-DRIVER or deleted target", async () => {
    const client = makeMockClient({ softDeleteDrivers: rpcError("DRIVER_NOT_FOUND") });
    const res = await send(client, "DELETE", { ids: [DRIVER_ID, ADMIN_ID] });
    expect(res.status).toBe(404);
    expect(client.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("returns 409 naming the blocked drivers and deletes nobody", async () => {
    const blockedDrivers = [
      { id: DRIVER_ID, fullName: "Nguyễn Văn A" },
      { id: DRIVER_2_ID, fullName: "Trần Văn B" }
    ];
    const client = makeMockClient({
      softDeleteDrivers: rpcError("DRIVER_HAS_ACTIVE_RIDE", {
        details: JSON.stringify(blockedDrivers)
      })
    });
    const res = await send(client, "DELETE", { ids: [DRIVER_ID, DRIVER_2_ID, uuid(1)] });
    expect(res).toEqual({
      status: 409,
      body: {
        error: "Không thể xóa vì tài xế đang có cuốc hoạt động: Nguyễn Văn A, Trần Văn B.",
        blockedDrivers
      }
    });
    expect(client.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("still returns 409 when the blocked driver details are unreadable", async () => {
    const client = makeMockClient({
      softDeleteDrivers: rpcError("DRIVER_HAS_ACTIVE_RIDE", { details: "oops" })
    });
    const res = await send(client, "DELETE", { ids: [DRIVER_ID] });
    expect(res.status).toBe(409);
    expect(res.body.blockedDrivers).toEqual([]);
  });

  it("retries a deadlocked RPC, up to 3 attempts", async () => {
    const deadlock = rpcError("deadlock detected", { code: "40P01" });
    const recovering = makeMockClient();
    vi.mocked(recovering.softDeleteDrivers).mockImplementationOnce(deadlock);
    expect((await send(recovering, "DELETE", { ids: [DRIVER_ID] })).status).toBe(200);
    expect(recovering.softDeleteDrivers).toHaveBeenCalledTimes(2);

    const stuck = makeMockClient({ softDeleteDrivers: deadlock });
    await expect(send(stuck, "DELETE", { ids: [DRIVER_ID] })).rejects.toThrow();
    expect(deadlock).toHaveBeenCalledTimes(4);
    expect(stuck.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("does not retry or touch Auth on an unexpected RPC error", async () => {
    const softDeleteDrivers = rpcError("boom", { code: "XX000" });
    const client = makeMockClient({ softDeleteDrivers });
    await expect(send(client, "DELETE", { ids: [DRIVER_ID] })).rejects.toThrow("boom");
    expect(softDeleteDrivers).toHaveBeenCalledTimes(1);
    expect(client.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  describe("when the Auth update fails", () => {
    /** Auth fails for DRIVER_ID only; that driver was inactive and OFFLINE. */
    function failingClient(overrides: Partial<AdminSupabaseLike> = {}) {
      const client = makeMockClient({
        softDeleteDrivers: vi.fn(async (ids: string[]) => ({
          data: ids.map((id) => ({
            deleted_driver_id: id,
            previous_is_active: id !== DRIVER_ID,
            previous_driver_status: id === DRIVER_ID ? "OFFLINE" : "AVAILABLE"
          })),
          error: null
        })),
        ...overrides
      });
      vi.mocked(client.auth.admin.updateUserById).mockImplementation(async (id) => ({
        error: id === DRIVER_ID ? { message: "auth down" } : null
      }));
      return client;
    }
    const ids = [DRIVER_ID, DRIVER_2_ID];

    it("restores that driver's previous state and still deletes the others", async () => {
      const client = failingClient();
      const res = await send(client, "DELETE", { ids });
      expect(res).toEqual({
        status: 200,
        body: {
          deletedIds: [DRIVER_2_ID],
          failed: [{ id: DRIVER_ID, error: expect.stringContaining("đã được khôi phục") }]
        }
      });
      expect(client.restoreDriverProfile).toHaveBeenCalledTimes(1);
      expect(client.restoreDriverProfile).toHaveBeenCalledWith(DRIVER_ID, {
        is_active: false,
        driver_status: "OFFLINE"
      });
    });

    it("treats a thrown Auth error the same way", async () => {
      const client = failingClient();
      vi.mocked(client.auth.admin.updateUserById).mockRejectedValue(new Error("network"));
      const res = await send(client, "DELETE", { ids });
      expect(res.status).toBe(200);
      expect(res.body.deletedIds).toEqual([]);
      expect(res.body.failed).toHaveLength(2);
      expect(client.restoreDriverProfile).toHaveBeenCalledTimes(2);
    });

    it.each([
      [
        "phone already reused",
        async () => ({ error: { code: "23505", message: "duplicate key" } }),
        "số điện thoại đã được dùng"
      ],
      [
        "other database error",
        async () => ({ error: { code: "XX000", message: "db" } }),
        "không thể khôi phục hồ sơ tài xế"
      ],
      [
        "thrown error",
        async () => {
          throw new Error("network");
        },
        "không thể khôi phục hồ sơ tài xế"
      ]
    ])("reports a failed rollback without failing the request: %s", async (_name, restore, text) => {
      const client = failingClient({ restoreDriverProfile: vi.fn(restore) });
      const res = await send(client, "DELETE", { ids });
      expect(res).toEqual({
        status: 200,
        body: {
          deletedIds: [DRIVER_2_ID],
          failed: [{ id: DRIVER_ID, error: expect.stringContaining(text) }]
        }
      });
    });
  });
});

describe("api/admin/drivers endpoint against a stubbed Supabase HTTP API", () => {
  type Call = { method: string; url: URL; body: Record<string, unknown> | null };
  let calls: Call[];
  let respond: (call: Call) => Response | undefined;

  beforeEach(() => {
    calls = [];
    respond = () => undefined;
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const text = await request.text();
      const call = {
        method: request.method,
        url: new URL(request.url),
        body: text ? JSON.parse(text) : null
      };
      calls.push(call);
      const custom = respond(call);
      if (custom) return custom;
      const { pathname, searchParams } = call.url;
      if (pathname === "/auth/v1/user") return Response.json({ id: ADMIN_ID });
      if (pathname.startsWith("/auth/v1/admin/users/")) return Response.json({ id: DRIVER_ID });
      if (pathname === "/rest/v1/rpc/soft_delete_drivers") {
        return Response.json([
          {
            deleted_driver_id: DRIVER_ID,
            previous_is_active: true,
            previous_driver_status: "AVAILABLE"
          }
        ]);
      }
      if (call.method === "PATCH") return Response.json({ id: DRIVER_ID });
      const id = searchParams.get("id")?.replace("eq.", "") ?? "";
      return Response.json(PROFILES[id] ? [PROFILES[id]] : []);
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const request = (method: string, body?: unknown) =>
    driversEndpoint.fetch(
      new Request("https://example.com/api/admin/drivers", {
        method,
        headers: { Authorization: "Bearer jwt" },
        body: body === undefined ? undefined : JSON.stringify(body)
      })
    );
  const find = (method: string, path: string) =>
    calls.find((c) => c.method === method && c.url.pathname === path);

  it("lists every supported method in Allow on 405", async () => {
    const res = await request("PUT", {});
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST, PATCH, DELETE");
  });

  it("deletes through the RPC and the Auth admin API", async () => {
    const res = await request("DELETE", { ids: [DRIVER_ID] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deletedIds: [DRIVER_ID], failed: [] });
    expect(find("POST", "/rest/v1/rpc/soft_delete_drivers")?.body).toEqual({
      p_driver_ids: [DRIVER_ID]
    });
    expect(find("PUT", `/auth/v1/admin/users/${DRIVER_ID}`)?.body).toEqual({
      email: `${DRIVER_ID}.deleted@bookcar.internal`,
      ban_duration: DEACTIVATED_BAN_DURATION
    });
    expect(find("GET", "/rest/v1/profiles")?.url.searchParams.get("select")).toContain("deleted_at");
  });

  it("maps the PostgREST error of a blocked delete to 409", async () => {
    const blockedDrivers = [{ id: DRIVER_ID, fullName: "Nguyễn Văn A" }];
    respond = ({ url }) =>
      url.pathname.startsWith("/rest/v1/rpc/")
        ? Response.json(
            {
              code: "P0001",
              message: "DRIVER_HAS_ACTIVE_RIDE",
              details: JSON.stringify(blockedDrivers),
              hint: null
            },
            { status: 400 }
          )
        : undefined;
    const res = await request("DELETE", { ids: [DRIVER_ID] });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ blockedDrivers });
  });

  it("restores only a still-deleted DRIVER row and detects a reused phone", async () => {
    respond = ({ method, url }) => {
      if (url.pathname.startsWith("/auth/v1/admin/")) {
        return Response.json({ msg: "auth down" }, { status: 422 });
      }
      if (method === "PATCH") {
        return Response.json(
          { code: "23505", message: "duplicate key", details: null, hint: null },
          { status: 409 }
        );
      }
      return undefined;
    };
    const res = await request("DELETE", { ids: [DRIVER_ID] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      deletedIds: [],
      failed: [{ id: DRIVER_ID, error: expect.stringContaining("số điện thoại đã được dùng") }]
    });
    const restore = find("PATCH", "/rest/v1/profiles");
    expect(restore?.body).toEqual({
      is_active: true,
      driver_status: "AVAILABLE",
      deleted_at: null
    });
    expect(Object.fromEntries(restore!.url.searchParams)).toMatchObject({
      id: `eq.${DRIVER_ID}`,
      role: "eq.DRIVER",
      deleted_at: "not.is.null"
    });
  });

  it("never updates a driver deleted while a PATCH is in flight", async () => {
    const res = await request("PATCH", { id: DRIVER_ID, cccdUrl: "" });
    expect(res.status).toBe(200);
    const update = find("PATCH", "/rest/v1/profiles");
    expect(update?.body).toEqual({ cccd_url: null });
    expect(update?.url.searchParams.get("deleted_at")).toBe("is.null");
  });

  it("hides unexpected RPC failures behind a generic 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    respond = ({ url }) =>
      url.pathname.startsWith("/rest/v1/rpc/")
        ? Response.json({ code: "XX000", message: "secret detail" }, { status: 400 })
        : undefined;
    const res = await request("DELETE", { ids: [DRIVER_ID] });
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("secret detail");
  });
});
