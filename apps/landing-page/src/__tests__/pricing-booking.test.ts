import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createSelectedServiceRequest, type SelectedServiceRequest } from "../App";
import {
  BookingSection,
  bookingSectionReducer,
  createInitialBookingState,
  serviceTypeOptions,
} from "../components/BookingSection";
import { PricingSection } from "../components/PricingSection";
import { PRICING_TIERS, type BookingServiceOption } from "../data/pricing";

type AnchorProps = {
  href?: string;
  className?: string;
  "aria-label"?: string;
  onClick?: () => void;
  children?: ReactNode;
};

type ElementProps = {
  className?: string;
  children?: ReactNode;
};

function collectElementsByType<P = ElementProps>(
  node: ReactNode,
  tagName: string,
  results: ReactElement<P>[] = [],
): ReactElement<P>[] {
  if (Array.isArray(node)) {
    for (const child of node) {
      collectElementsByType(child, tagName, results);
    }
    return results;
  }

  if (!isValidElement(node)) {
    return results;
  }

  if (node.type === tagName) {
    results.push(node as ReactElement<P>);
  }

  const props = node.props as { children?: ReactNode };
  if (props.children) {
    collectElementsByType(props.children, tagName, results);
  }

  return results;
}

describe("PricingSection -> BookingSection CTA pre-fill flow", () => {
  it("maps all 5 pricing table rows 1:1 with BookingSection serviceTypeOptions", () => {
    expect(PRICING_TIERS).toHaveLength(5);
    expect(PRICING_TIERS.map((tier) => tier.bookingServiceType)).toEqual([
      "Đăng kiểm hộ",
      "Lái hộ nội thành",
      "Lái hộ sau tiệc",
      "Lái hộ đi tỉnh",
      "Giao nhận xe hộ",
    ]);
    expect(new Set(PRICING_TIERS.map((tier) => tier.bookingServiceType))).toEqual(
      new Set(serviceTypeOptions),
    );
  });

  it("wires every pricing table row CTA to #booking and pre-fills BookingSection for all 5 rows", () => {
    const onSelectService = vi.fn<(serviceType: BookingServiceOption) => void>();
    const tree = PricingSection({ onSelectService });
    const rows = collectElementsByType<ElementProps>(tree, "tr").filter((el) =>
      el.props.className?.includes("pricing-row"),
    );

    expect(rows).toHaveLength(5);

    let selectedRequest: SelectedServiceRequest | null = null;
    let bookingState = createInitialBookingState(selectedRequest);

    rows.forEach((row, index) => {
      const tier = PRICING_TIERS[index];
      const ctaLinks = collectElementsByType<AnchorProps>(row, "a").filter((el) =>
        el.props.className?.includes("pricing-cta"),
      );
      expect(ctaLinks).toHaveLength(1);

      const link = ctaLinks[0];
      expect(link.props.href).toBe("#booking");
      expect(link.props["aria-label"]).toBe(`${tier.ctaLabel} — ${tier.name}`);
      expect(link.props.className).toContain(tier.featured ? "button-primary" : "button-outline");

      const spans = collectElementsByType<ElementProps>(link, "span");
      const desktopSpan = spans.find((span) => span.props.className === "pricing-cta-desktop");
      const mobileSpan = spans.find((span) => span.props.className === "pricing-cta-mobile");
      expect(desktopSpan?.props.children).toBe(tier.ctaLabel);
      expect(mobileSpan?.props.children).toBe(tier.mobileCtaLabel);

      link.props.onClick?.();
      expect(onSelectService).toHaveBeenLastCalledWith(tier.bookingServiceType);

      selectedRequest = createSelectedServiceRequest(selectedRequest, tier.bookingServiceType);
      bookingState = bookingSectionReducer(bookingState, {
        type: "apply_selected_service",
        serviceType: selectedRequest.serviceType,
      });
      expect(bookingState.serviceType).toBe(tier.bookingServiceType);

      const renderedBooking = renderToString(
        createElement(BookingSection, { selectedService: selectedRequest }),
      );
      expect(renderedBooking).toContain(
        `<option value="${tier.bookingServiceType}" selected="">${tier.bookingServiceType}</option>`,
      );
    });

    expect(onSelectService).toHaveBeenCalledTimes(5);
  });

  it("increments requestId on repeat clicks of the same row, clears stale validation error, and resets BookingConfirmation", () => {
    let selectedRequest: SelectedServiceRequest | null = null;
    let bookingState = createInitialBookingState(selectedRequest);
    expect(bookingState.serviceType).toBe("");

    // Simulate clicking the featured "Lái hộ sau tiệc" row while form has a stale serviceType validation error
    bookingState = bookingSectionReducer(bookingState, {
      type: "set_error",
      error: { field: "serviceType", message: "Vui lòng chọn loại dịch vụ." },
    });

    const tree = PricingSection({
      onSelectService: (serviceType) => {
        selectedRequest = createSelectedServiceRequest(selectedRequest, serviceType);
        bookingState = bookingSectionReducer(bookingState, {
          type: "apply_selected_service",
          serviceType: selectedRequest.serviceType,
        });
      },
    });
    const ctaLinks = collectElementsByType<AnchorProps>(tree, "a").filter((el) =>
      el.props.className?.includes("pricing-cta"),
    );

    const afterPartyIndex = PRICING_TIERS.findIndex((tier) => tier.id === "after-party");
    expect(afterPartyIndex).toBe(2);

    // 1. First click on "Lái hộ sau tiệc" pre-fills select and clears stale serviceType error
    ctaLinks[afterPartyIndex].props.onClick?.();
    expect(selectedRequest).toEqual({ serviceType: "Lái hộ sau tiệc", requestId: 1 });
    expect(bookingState.serviceType).toBe("Lái hộ sau tiệc");
    expect(bookingState.error).toBeNull();
    expect(bookingState.details).toBeNull();

    // 2. User manually changes serviceType to another option, then clicks the SAME row again
    bookingState = bookingSectionReducer(bookingState, {
      type: "set_service_type",
      serviceType: "Lái hộ nội thành",
    });
    expect(bookingState.serviceType).toBe("Lái hộ nội thành");

    ctaLinks[afterPartyIndex].props.onClick?.();
    expect(selectedRequest).toEqual({ serviceType: "Lái hộ sau tiệc", requestId: 2 });
    expect(bookingState.serviceType).toBe("Lái hộ sau tiệc");

    // 3. User submits booking (entering BookingConfirmation), then clicks the SAME row again
    bookingState = bookingSectionReducer(bookingState, {
      type: "submit_success",
      details: [
        { label: "Loại dịch vụ", value: "Lái hộ sau tiệc" },
        { label: "Số điện thoại", value: "0964344322" },
      ],
    });
    expect(bookingState.details).not.toBeNull();

    ctaLinks[afterPartyIndex].props.onClick?.();
    expect(selectedRequest).toEqual({ serviceType: "Lái hộ sau tiệc", requestId: 3 });
    expect(bookingState.details).toBeNull();
    expect(bookingState.serviceType).toBe("Lái hộ sau tiệc");
    expect(bookingState.error).toBeNull();

    // 4. Clicking another row switches selection cleanly
    const longDistanceIndex = PRICING_TIERS.findIndex((tier) => tier.id === "long-distance");
    expect(longDistanceIndex).toBe(3);
    ctaLinks[longDistanceIndex].props.onClick?.();
    expect(selectedRequest).toEqual({ serviceType: "Lái hộ đi tỉnh", requestId: 4 });
    expect(bookingState.serviceType).toBe("Lái hộ đi tỉnh");
    expect(bookingState.details).toBeNull();
  });

  it("renders BookingSection with the selected tier pre-selected in the serviceType select", () => {
    const emptyHtml = renderToString(createElement(BookingSection));
    expect(emptyHtml).toContain('<option value="" disabled="" selected="">Chọn loại dịch vụ...</option>');

    for (const tier of PRICING_TIERS) {
      const html = renderToString(
        createElement(BookingSection, {
          selectedService: { serviceType: tier.bookingServiceType, requestId: 1 },
        }),
      );
      expect(html).toContain(`<option value="${tier.bookingServiceType}" selected="">${tier.bookingServiceType}</option>`);
    }
  });
});
