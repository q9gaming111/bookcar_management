import {
  createDriverSchema,
  type DeleteDriversResult,
  type Profile
} from "@bookcar/shared";

type DriverName = Pick<Profile, "id" | "fullName">;

const MAX_LISTED_NAMES = 3;

const parseCccdUrl = (value: string | null | undefined) =>
  createDriverSchema.shape.cccdUrl.safeParse(value);

/** Message to show under the CCCD field, or null when the value is acceptable. */
export function getCccdUrlError(value: string): string | null {
  const parsed = parseCccdUrl(value);
  return parsed.success
    ? null
    : parsed.error.issues[0]?.message || "Link CCCD không hợp lệ.";
}

/** The stored link if it is safe to use as an href, otherwise null. */
export function getSafeCccdUrl(value: string | null | undefined): string | null {
  const parsed = parseCccdUrl(value);
  return parsed.success ? parsed.data : null;
}

/** Drops ids that are no longer listed; returns the same set if none are. */
export function pruneSelection(
  selectedIds: ReadonlySet<string>,
  drivers: DriverName[]
): ReadonlySet<string> {
  const kept = drivers.filter((d) => selectedIds.has(d.id));
  return kept.length === selectedIds.size
    ? selectedIds
    : new Set(kept.map((d) => d.id));
}

function summarizeNames(names: string[]): string {
  const listed = names.slice(0, MAX_LISTED_NAMES).join(", ");
  const rest = names.length - MAX_LISTED_NAMES;
  return rest > 0 ? `${listed} và ${rest} tài xế khác` : listed;
}

export function describeDeleteTargets(targets: DriverName[]): {
  title: string;
  description: string;
} {
  const consequence =
    "Tài khoản sẽ bị khóa đăng nhập và ẩn khỏi danh sách; lịch sử cuốc vẫn được giữ lại.";
  const names = summarizeNames(targets.map((d) => d.fullName));
  return targets.length === 1
    ? {
        title: "Xóa tài xế",
        description: `Bạn có chắc muốn xóa tài xế ${names}? ${consequence}`
      }
    : {
        title: `Xóa ${targets.length} tài xế`,
        description: `Bạn có chắc muốn xóa ${targets.length} tài xế: ${names}? ${consequence}`
      };
}

export function describeDeleteResult(
  { deletedIds, failed }: DeleteDriversResult,
  targets: DriverName[]
): {
  variant: "success" | "warning" | "error";
  title: string;
  description?: string;
} {
  const nameOf = (id: string) =>
    targets.find((d) => d.id === id)?.fullName ?? "Tài xế";

  if (failed.length === 0) {
    return {
      variant: "success",
      title:
        targets.length === 1
          ? `Đã xóa tài xế ${nameOf(targets[0].id)}`
          : `Đã xóa ${deletedIds.length} tài xế`
    };
  }

  const reasons = [...new Set(failed.map((f) => f.error))].join(" ");
  return {
    variant: deletedIds.length > 0 ? "warning" : "error",
    title:
      deletedIds.length > 0
        ? `Đã xóa ${deletedIds.length} tài xế, ${failed.length} tài xế thất bại`
        : `Không thể xóa ${failed.length} tài xế`,
    description: `${summarizeNames(failed.map((f) => nameOf(f.id)))}: ${reasons}`
  };
}
