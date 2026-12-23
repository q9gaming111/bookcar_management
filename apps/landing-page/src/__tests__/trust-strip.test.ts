import { describe, expect, it } from "vitest";
import { render } from "../entry-server";

describe("trust strip", () => {
  const strip = render().match(/<ul class="trust-strip"[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? "";
  const items = strip.match(/<li>[\s\S]*?<\/li>/g) ?? [];

  it("renders four items, each with an icon", () => {
    expect(items).toHaveLength(4);
    for (const item of items) {
      expect(item).toContain("<svg");
    }
  });

  it("includes the responsibility commitment", () => {
    expect(items[3]).toContain("<strong>Trách nhiệm</strong><p>An toàn tuyệt đối</p>");
  });
});
