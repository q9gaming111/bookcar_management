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
  it("maps all 6 pricing cards 1:1 with BookingSection serviceTypeOptions", () => {
    expect(PRICING_TIERS).toHaveLength(6);
    expect(PRICING_TIERS.map((tier) => tier.bookingServiceType)).toEqual([
      "Bạn uống tôi lái",
      "Đăng kiểm hộ",
      "Thuê tài xế theo giờ",
      "Thuê tài xế theo ngày",
      "Thuê tài xế đường dài",
      "Thuê tài xế tháng",
    ]);
    expect(new Set(PRICING_TIERS.map((tier) => tier.bookingServiceType))).toEqual(
      new Set(serviceTypeOptions),
    );
  });

  it("wires every pricing card CTA to #booking with label 'Đặt ngay' and pre-fills BookingSection for all 6 cards", () => {
    const onSelectService = vi.fn<(serviceType: BookingServiceOption) => void>();
    const tree = PricingSection({ onSelectService });
    const cards = collectElementsByType<ElementProps>(tree, "li").filter((el) =>
      el.props.className?.includes("pricing-card"),
    );

    expect(cards).toHaveLength(6);

    let selectedRequest: SelectedServiceRequest | null = null;
    let bookingState = createInitialBookingState(selectedRequest);

    cards.forEach((card, index) => {
      const tier = PRICING_TIERS[index];
      const ctaLinks = collectElementsByType<AnchorProps>(card, "a").filter((el) =>
        el.props.className?.includes("pricing-card-cta"),
      );
      expect(ctaLinks).toHaveLength(1);

      const link = ctaLinks[0];
      expect(link.props.href).toBe("#booking");
      expect(link.props["aria-label"]).toBe(`Đặt ngay — ${tier.name}`);

      const spans = collectElementsByType<ElementProps>(link, "span");
      expect(spans[0]?.props.children).toBe("Đặt ngay");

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

    expect(onSelectService).toHaveBeenCalledTimes(6);
  });

  it("increments requestId on repeat clicks of the same card, clears stale validation error, and resets BookingConfirmation", () => {
    let selectedRequest: SelectedServiceRequest | null = null;
    let bookingState = createInitialBookingState(selectedRequest);
    expect(bookingState.serviceType).toBe("");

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
      el.props.className?.includes("pricing-card-cta"),
    );

    const inspectionIndex = PRICING_TIERS.findIndex((tier) => tier.id === "vehicle-inspection");
    expect(inspectionIndex).toBe(1);

    ctaLinks[inspectionIndex].props.onClick?.();
    expect(selectedRequest).toEqual({ serviceType: "Đăng kiểm hộ", requestId: 1 });
    expect(bookingState.serviceType).toBe("Đăng kiểm hộ");
    expect(bookingState.error).toBeNull();
    expect(bookingState.details).toBeNull();

    bookingState = bookingSectionReducer(bookingState, {
      type: "set_service_type",
      serviceType: "Bạn uống tôi lái",
    });
    expect(bookingState.serviceType).toBe("Bạn uống tôi lái");

    ctaLinks[inspectionIndex].props.onClick?.();
    expect(selectedRequest).toEqual({ serviceType: "Đăng kiểm hộ", requestId: 2 });
    expect(bookingState.serviceType).toBe("Đăng kiểm hộ");

    bookingState = bookingSectionReducer(bookingState, {
      type: "submit_success",
      details: [
        { label: "Loại dịch vụ", value: "Đăng kiểm hộ" },
        { label: "Số điện thoại", value: "0964344322" },
      ],
    });
    expect(bookingState.details).not.toBeNull();

    ctaLinks[inspectionIndex].props.onClick?.();
    expect(selectedRequest).toEqual({ serviceType: "Đăng kiểm hộ", requestId: 3 });
    expect(bookingState.details).toBeNull();
    expect(bookingState.serviceType).toBe("Đăng kiểm hộ");
    expect(bookingState.error).toBeNull();

    const longDistanceIndex = PRICING_TIERS.findIndex((tier) => tier.id === "long-distance-driver");
    expect(longDistanceIndex).toBe(4);
    ctaLinks[longDistanceIndex].props.onClick?.();
    expect(selectedRequest).toEqual({ serviceType: "Thuê tài xế đường dài", requestId: 4 });
    expect(bookingState.serviceType).toBe("Thuê tài xế đường dài");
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
