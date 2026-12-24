import { describe, expect, it } from "vitest";
import {
  describeDeleteResult,
  describeDeleteTargets,
  getCccdUrlError,
  getSafeCccdUrl,
  pruneSelection
} from "../drivers";

const driver = (n: number) => ({ id: `id-${n}`, fullName: `Tài xế ${n}` });
const drivers = [1, 2, 3, 4, 5].map(driver);

describe("CCCD link helpers", () => {
  it("accepts http and https links", () => {
    for (const url of ["http://a.vn/x", "https://a.vn/x?y=1"]) {
      expect(getCccdUrlError(url)).toBeNull();
      expect(getSafeCccdUrl(url)).toBe(url);
    }
  });

  it("treats an empty value as valid but not linkable", () => {
    expect(getCccdUrlError("  ")).toBeNull();
    for (const empty of ["", null, undefined]) {
      expect(getSafeCccdUrl(empty)).toBeNull();
    }
  });

  it.each(["abc", "http:a.vn", "javascript:alert(1)", "data:text/html,x", "ftp://a.vn"])(
    "rejects %s",
    (url) => {
      expect(getCccdUrlError(url)).toContain("Link CCCD không hợp lệ");
      expect(getSafeCccdUrl(url)).toBeNull();
    }
  );

  it("rejects links over 2048 characters", () => {
    expect(getCccdUrlError(`https://a.vn/${"x".repeat(2048)}`)).toContain("2048");
  });
});

describe("pruneSelection", () => {
  it("drops ids that are no longer listed", () => {
    const pruned = pruneSelection(new Set(["id-1", "gone"]), drivers);
    expect([...pruned]).toEqual(["id-1"]);
  });

  it("returns the same set when nothing changed", () => {
    const selected = new Set(["id-1", "id-2"]);
    expect(pruneSelection(selected, drivers)).toBe(selected);
  });
});

describe("delete messages", () => {
  it("names the driver when deleting one", () => {
    const { title, description } = describeDeleteTargets([driver(1)]);
    expect(title).toBe("Xóa tài xế");
    expect(description).toContain("tài xế Tài xế 1?");
  });

  it("gives the count and a shortened name list when deleting several", () => {
    const { title, description } = describeDeleteTargets(drivers);
    expect(title).toBe("Xóa 5 tài xế");
    expect(description).toContain(
      "5 tài xế: Tài xế 1, Tài xế 2, Tài xế 3 và 2 tài xế khác?"
    );
  });

  it("reports success", () => {
    expect(
      describeDeleteResult({ deletedIds: ["id-1"], failed: [] }, [driver(1)])
    ).toEqual({ variant: "success", title: "Đã xóa tài xế Tài xế 1" });
    expect(
      describeDeleteResult(
        { deletedIds: ["id-1", "id-2"], failed: [] },
        drivers.slice(0, 2)
      ).title
    ).toBe("Đã xóa 2 tài xế");
  });

  it("warns with both counts and the failed names on partial failure", () => {
    const result = describeDeleteResult(
      { deletedIds: ["id-1"], failed: [{ id: "id-2", error: "Lỗi Auth." }] },
      drivers.slice(0, 2)
    );
    expect(result).toEqual({
      variant: "warning",
      title: "Đã xóa 1 tài xế, 1 tài xế thất bại",
      description: "Tài xế 2: Lỗi Auth."
    });
  });

  it("reports an error when nothing was deleted", () => {
    const result = describeDeleteResult(
      { deletedIds: [], failed: [{ id: "id-1", error: "Lỗi Auth." }] },
      [driver(1)]
    );
    expect(result.variant).toBe("error");
    expect(result.title).toBe("Không thể xóa 1 tài xế");
  });
});
