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

describe("DriversPage", () => {
  it("shows the short licence badge above experience and GPLX", () => {
    const html = render([base]);
    expect(html).toMatch(/>B2<\/span><p[^>]*>5 năm kinh nghiệm • GPLX: 790192004512<\/p>/);
    expect(html).not.toContain("Bằng B2");
    expect(html).not.toContain("Số sàn");
  });

  it("handles a driver without licence details", () => {
    const html = render([
      { ...base, licenseClass: null, licenseNumber: null, experienceYears: null }
    ]);
    expect(html).toMatch(/>Chưa có bằng<\/span><p[^>]*>Chưa rõ KN<\/p>/);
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

  it("labels the checkboxes and the row delete button", () => {
    const html = render([base]);
    expect(html).toContain('aria-label="Chọn tất cả tài xế"');
    expect(html).toContain('aria-label="Chọn tài xế Nguyễn Văn A"');
    expect(html).toContain('aria-label="Xóa tài xế Nguyễn Văn A"');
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
