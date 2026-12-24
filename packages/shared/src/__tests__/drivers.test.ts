import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SupabaseRepository,
  UnconfiguredRepository,
  createDriverSchema,
  updateDriverSchema
} from "../index";

const DRIVER_ID = "11111111-1111-4111-8111-111111111111";
const CCCD_URL = "https://drive.example.com/cccd/1?view=front";
const DELETED_AT = "2026-12-24T01:00:00.000Z";

function dbProfile(overrides: Record<string, unknown> = {}) {
  return {
    id: DRIVER_ID,
    phone: "0901234567",
    full_name: "Nguyễn Văn A",
    role: "DRIVER",
    is_active: true,
    license_class: "B2",
    license_number: null,
    experience_years: 5,
    home_area: null,
    cccd_url: null,
    driver_status: "OFFLINE",
    deleted_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

/** In-memory profiles table that applies the eq/is filters it receives. */
function setup(rows: ReturnType<typeof dbProfile>[], token: string | null = "token-1") {
  const signOut = vi.fn(async () => ({ error: null }));
  const from = () => {
    let result: Record<string, unknown>[] = rows;
    const filter = (column: string, value: unknown) => {
      result = result.filter((row) => row[column] === value);
      return query;
    };
    const query = {
      select: () => query,
      eq: filter,
      is: filter,
      order: async () => ({ data: result, error: null }),
      single: async () => ({ data: result[0] ?? null, error: null })
    };
    return query;
  };
  const session = token ? { access_token: token, user: { id: DRIVER_ID } } : null;
  const client = {
    from,
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      signInWithPassword: async () => ({
        data: { session, user: { id: DRIVER_ID } },
        error: null
      }),
      signOut
    }
  } as unknown as SupabaseClient;
  return { repo: new SupabaseRepository(client, "https://admin.test"), signOut };
}

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(JSON.stringify(body), { status })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each([
  [
    "createDriverSchema",
    createDriverSchema,
    {
      fullName: "Nguyễn Văn A",
      phone: "0901234567",
      password: "secret1",
      licenseClass: "B2"
    }
  ],
  ["updateDriverSchema", updateDriverSchema, {}]
] as const)("%s cccdUrl", (_name, schema, base) => {
  const parse = (cccdUrl: unknown) => schema.safeParse({ ...base, cccdUrl });

  it.each([[""], ["   "], [null], [undefined]])("normalizes %j to null", (value) => {
    const result = parse(value);
    expect(result.success).toBe(true);
    expect(result.data?.cccdUrl).toBeNull();
  });

  it("normalizes a missing key to null", () => {
    expect(schema.safeParse(base).data?.cccdUrl).toBeNull();
  });

  it.each([
    [CCCD_URL, CCCD_URL],
    ["http://example.com/a", "http://example.com/a"],
    ["HTTPS://EXAMPLE.COM/a", "HTTPS://EXAMPLE.COM/a"],
    [`  ${CCCD_URL}  `, CCCD_URL]
  ])("accepts %j", (value, expected) => {
    expect(parse(value).data?.cccdUrl).toBe(expected);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "ftp://example.com/a",
    "file:///etc/passwd",
    "vbscript:msgbox(1)",
    "example.com/a",
    "http:example.com",
    "https://",
    "not a url",
    123
  ])("rejects %j with a Vietnamese message", (value) => {
    const result = parse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toHaveLength(1);
    expect(result.error?.issues[0]).toMatchObject({
      path: ["cccdUrl"],
      message: "Link CCCD không hợp lệ (chỉ chấp nhận http:// hoặc https://)"
    });
  });

  it("accepts 2048 characters and rejects 2049", () => {
    const prefix = "https://example.com/";
    const url = (length: number) => prefix + "a".repeat(length - prefix.length);
    expect(parse(url(2048)).success).toBe(true);
    const tooLong = parse(url(2049));
    expect(tooLong.success).toBe(false);
    expect(tooLong.error?.issues[0].message).toBe("Link CCCD tối đa 2048 ký tự");
  });
});

describe("SupabaseRepository driver profiles", () => {
  it("maps cccd_url and deleted_at", async () => {
    stubFetch(200, {
      driver: dbProfile({ cccd_url: CCCD_URL, deleted_at: DELETED_AT })
    });
    const driver = await setup([]).repo.updateDriver(DRIVER_ID, { cccdUrl: CCCD_URL });
    expect(driver).toMatchObject({ cccdUrl: CCCD_URL, deletedAt: DELETED_AT });
  });

  it("hides soft-deleted drivers from listDrivers", async () => {
    const { repo } = setup([
      dbProfile({ cccd_url: CCCD_URL }),
      dbProfile({ id: "deleted", deleted_at: DELETED_AT })
    ]);
    const drivers = await repo.listDrivers();
    expect(drivers).toHaveLength(1);
    expect(drivers[0]).toMatchObject({
      id: DRIVER_ID,
      cccdUrl: CCCD_URL,
      deletedAt: null
    });
  });

  it("rejects a soft-deleted profile on session restore and sign-in", async () => {
    const { repo, signOut } = setup([dbProfile({ deleted_at: DELETED_AT })]);
    expect(await repo.getSession()).toBeNull();
    await expect(repo.signInWithPhone("0901234567", "secret1")).rejects.toThrow(
      "Tài khoản đã bị xóa"
    );
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("still accepts an active profile", async () => {
    const session = await setup([dbProfile()]).repo.getSession();
    expect(session?.user.id).toBe(DRIVER_ID);
  });
});

describe("deleteDrivers", () => {
  it("sends DELETE with the bearer token and returns the API result", async () => {
    const result = {
      deletedIds: [DRIVER_ID],
      failed: [{ id: "driver-2", error: "Lỗi Auth" }]
    };
    const fetchMock = stubFetch(200, result);

    expect(await setup([]).repo.deleteDrivers([DRIVER_ID, "driver-2"])).toEqual(result);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://admin.test/api/admin/drivers");
    expect(init.method).toBe("DELETE");
    expect(init.headers).toMatchObject({ Authorization: "Bearer token-1" });
    expect(JSON.parse(init.body as string)).toEqual({ ids: [DRIVER_ID, "driver-2"] });
  });

  it("surfaces the API error message", async () => {
    const error = "Tài xế Nguyễn Văn A đang có cuốc hoạt động.";
    stubFetch(409, { error });
    await expect(setup([]).repo.deleteDrivers([DRIVER_ID])).rejects.toThrow(error);
  });

  it("does not call the API without a session", async () => {
    const fetchMock = stubFetch(200, {});
    await expect(setup([], null).repo.deleteDrivers([DRIVER_ID])).rejects.toThrow(
      "Phiên đăng nhập đã hết hạn."
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails when Supabase is not configured", async () => {
    await expect(new UnconfiguredRepository().deleteDrivers([DRIVER_ID])).rejects.toThrow(
      "Chưa cấu hình kết nối Supabase"
    );
  });
});
