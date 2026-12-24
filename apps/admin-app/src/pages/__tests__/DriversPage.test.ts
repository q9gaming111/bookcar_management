import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Profile } from "@bookcar/shared";
import { ToastProvider } from "@bookcar/ui";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DriversPage } from "../DriversPage";

vi.mock("../../lib/repo", () => ({ repo: {} }));

const base: Profile = {
  id: "d1",
  phone: "0901234567",
  fullName: "Nguyễn Văn A",
  role: "DRIVER",
  isActive: true,
  licenseClass: "B2",
  licenseNumber: "790192004512",
  experienceYears: 5,
  homeArea: "Quận 1",
  cccdUrl: "https://example.com/cccd",
  driverStatus: "AVAILABLE",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z"
};

function render(drivers?: Profile[]) {
  const client = new QueryClient();
  if (drivers) client.setQueryData(["drivers"], drivers);
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(ToastProvider, null, createElement(DriversPage))
    )
  );
}

const bulkButton = (html: string) =>
  html.match(/<button[^>]*>(?:(?!<\/button>).)*Xóa đã chọn(?:(?!<\/button>).)*/)?.[0];

const licenceRows = (html: string) =>
  html
    .match(/<div class="flex flex-col items-start gap-1">(.*?)<\/div>/)?.[1]
    ?.match(/<(span|p)\b.*?<\/\1>/g) ?? [];

const rowActions = (html: string) =>
  html.match(/<button[^>]*\bsize-8\b[^>]*>.*?<\/button>/g) ?? [];

describe("DriversPage", () => {
  it("stacks licence badge, GPLX tag and experience in order", () => {
    const [badge, gplx, experience, ...rest] = licenceRows(render([base]));
    expect(badge).toMatch(/^<span class="[^"]*\btext-xs\b[^"]*">B2<\/span>$/);
    expect(gplx).toMatch(
      /^<span class="[^"]*text-\[13px\][^"]*">GPLX: 790192004512<\/span>$/
    );
    expect(experience).toMatch(
      /^<p class="[^"]*text-\[11px\][^"]*">5 năm kinh nghiệm<\/p>$/
    );
    expect(rest).toEqual([]);
  });

  it.each([null, ""])("hides the GPLX row for licence number %j", (licenseNumber) => {
    const html = render([{ ...base, licenseNumber }]);
    const rows = licenceRows(html);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain(">B2</span>");
    expect(rows[1]).toMatch(/text-\[11px\][^>]*>5 năm kinh nghiệm<\/p>$/);
    expect(html).not.toContain("GPLX:");
  });

  it("handles a driver without licence details", () => {
    const rows = licenceRows(
      render([
        { ...base, licenseClass: null, licenseNumber: null, experienceYears: null }
      ])
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain(">Chưa có bằng</span>");
    expect(rows[1]).toContain(">Chưa rõ KN</p>");
  });

  it("opens a valid CCCD link in a new tab", () => {
    const link = render([base]).match(/<a [^>]*>/)?.[0];
    expect(link).toContain('href="https://example.com/cccd"');
    expect(link).toContain('target="_blank"');
    expect(link).toContain('rel="noopener noreferrer"');
    expect(link).toContain(
      'aria-label="Mở link CCCD của Nguyễn Văn A trong tab mới"'
    );
  });

  it.each([null, "", "javascript:alert(1)", "abc"])(
    "renders no link for CCCD %j",
    (cccdUrl) => {
      const html = render([{ ...base, cccdUrl }]);
      expect(html).not.toContain("<a ");
      expect(html).toContain('<span class="text-slate-400">—</span>');
    }
  );

  it.each([
    [true, "Khóa tài khoản", "lucide-lock", "amber"],
    [false, "Mở khóa tài khoản", "lucide-lock-open", "emerald"]
  ])(
    "renders labelled icon-only row actions when isActive is %s",
    (isActive, lockTitle, lockIcon, lockColor) => {
      const buttons = rowActions(render([{ ...base, isActive }]));
      const expected = [
        ["Sửa tài xế", "lucide-pencil", "slate"],
        [lockTitle, lockIcon, lockColor],
        ["Xóa tài xế", "lucide-trash2", "rose"]
      ];
      expect(buttons).toHaveLength(expected.length);
      expected.forEach(([title, icon, color], i) => {
        const button = buttons[i];
        expect(button).toContain(`aria-label="${title} Nguyễn Văn A"`);
        expect(button).toContain(`title="${title}"`);
        expect(button).toContain(`border-${color}-200`);
        expect(button).toContain("focus-visible:outline-2");
        expect(button).toMatch(new RegExp(`<svg[^>]*\\b${icon}[ "]`));
        expect(button).toMatch(/<svg[^>]*aria-hidden="true"/);
        expect(button.replace(/<[^>]*>/g, "")).toBe("");
      });
    }
  );

  it("labels the checkboxes", () => {
    const html = render([base]);
    expect(html).toContain('aria-label="Chọn tất cả tài xế"');
    expect(html).toContain('aria-label="Chọn tài xế Nguyễn Văn A"');
  });

  it("disables bulk delete with nothing selected, in every list state", () => {
    for (const html of [render(), render([]), render([base])]) {
      expect(bulkButton(html)).toContain("disabled=\"\"");
    }
    expect(render()).toContain("animate-pulse");
    expect(render([])).toContain("Chưa có tài xế nào");
    expect(render([])).not.toContain("<table");
  });
});
