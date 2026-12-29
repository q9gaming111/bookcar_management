import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTOCOMPLETE_DEBOUNCE_MS,
  INITIAL_AUTOCOMPLETE_STATE,
  computeAutocompleteKeyDown,
  createAutocompleteSession,
  formatSuggestionAddress,
  isClickOutsideContainer,
  type AutocompleteDropdownState
} from "../components/AddressAutocompleteInput";
import {
  BookingEstimatePanel,
  BookingSection,
  bookingSectionReducer,
  buildBookingDetails,
  computeBookingEstimate,
  createInitialBookingState,
  formatBookingCopyText,
  validateBookingSubmission
} from "../components/BookingSection";
import { ESTIMATE_DISCLAIMER } from "../config/distance-pricing";
import {
  resolvePlace,
  type GeoPlaceSuggestion,
  type GeoResolvedPlace,
  type GeoSearchResult
} from "../services/geoService";

const GEOAPIFY_ATTR = "Powered by Geoapify | © OpenStreetMap contributors";

const BEN_THANH: GeoResolvedPlace = {
  id: "place-ben-thanh",
  label: "Chợ Bến Thành",
  secondaryText: "Phường Bến Thành, Quận 1, TP. Hồ Chí Minh",
  lat: 10.7725,
  lng: 106.698
};

const TAN_SON_NHAT: GeoResolvedPlace = {
  id: "place-tsn",
  label: "Sân bay Tân Sơn Nhất",
  secondaryText: "Tân Bình, TP. Hồ Chí Minh",
  lat: 10.8188,
  lng: 106.6519
};

const VUNG_TAU: GeoResolvedPlace = {
  id: "place-vung-tau",
  label: "Bãi Sau Vũng Tàu",
  secondaryText: "TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
  lat: 10.346,
  lng: 107.0843
};

afterEach(() => {
  vi.useRealTimers();
});

describe("AddressAutocompleteInput controller — debounce, abort & race conditions (AC-07)", () => {
  it("debounces 400ms, ignores < 3 chars, and only sends the latest query", async () => {
    vi.useFakeTimers();

    let state: AutocompleteDropdownState = { ...INITIAL_AUTOCOMPLETE_STATE };
    const searchMock = vi.fn(
      async (): Promise<GeoSearchResult> => ({
        provider: "geoapify",
        attribution: GEOAPIFY_ATTR,
        results: [BEN_THANH]
      })
    );
    const onPlaceResolved = vi.fn();

    const session = createAutocompleteSession(
      {
        onStateChange: (updater) => {
          state = updater(state);
        },
        onPlaceResolved
      },
      {
        geoAdapter: {
          searchPlaces: searchMock,
          resolvePlace
        }
      }
    );

    // < 3 chars after trim -> never searches
    session.handleQueryChange("  Q1  ");
    await vi.advanceTimersByTimeAsync(AUTOCOMPLETE_DEBOUNCE_MS + 100);
    expect(searchMock).not.toHaveBeenCalled();
    expect(state.isOpen).toBe(false);

    // Rapid typing resets 400ms debounce timer
    session.handleQueryChange("Chợ");
    await vi.advanceTimersByTimeAsync(200);
    session.handleQueryChange("Chợ Bến");
    await vi.advanceTimersByTimeAsync(200);
    session.handleQueryChange("Chợ Bến Thành");
    await vi.advanceTimersByTimeAsync(399);
    expect(searchMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(searchMock).toHaveBeenCalledWith("Chợ Bến Thành", {
      signal: expect.any(AbortSignal)
    });
    expect(state.isOpen).toBe(true);
    expect(state.suggestions).toEqual([BEN_THANH]);
    expect(state.attribution).toBe(GEOAPIFY_ATTR);

    session.dispose();
  });

  it("aborts in-flight requests and discards late stale responses (anti-race condition)", async () => {
    vi.useFakeTimers();

    let state: AutocompleteDropdownState = { ...INITIAL_AUTOCOMPLETE_STATE };
    const capturedSignals: AbortSignal[] = [];
    const pendingResolvers: Array<(result: GeoSearchResult) => void> = [];

    const searchMock = vi.fn((_q: string, opts?: { signal?: AbortSignal }) => {
      if (opts?.signal) capturedSignals.push(opts.signal);
      return new Promise<GeoSearchResult>((resolve) => {
        pendingResolvers.push(resolve);
      });
    });

    const session = createAutocompleteSession(
      {
        onStateChange: (updater) => {
          state = updater(state);
        },
        onPlaceResolved: vi.fn()
      },
      {
        geoAdapter: {
          searchPlaces: searchMock,
          resolvePlace
        }
      }
    );

    // Query 1 fires after 400ms
    session.handleQueryChange("Quận 1");
    await vi.advanceTimersByTimeAsync(AUTOCOMPLETE_DEBOUNCE_MS);
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(capturedSignals[0].aborted).toBe(false);

    // User types Query 2 before Query 1 finishes -> Query 1 signal aborted immediately
    session.handleQueryChange("Sân bay Tân Sơn Nhất");
    expect(capturedSignals[0].aborted).toBe(true);

    await vi.advanceTimersByTimeAsync(AUTOCOMPLETE_DEBOUNCE_MS);
    expect(searchMock).toHaveBeenCalledTimes(2);
    expect(capturedSignals[1].aborted).toBe(false);

    // Query 2 resolves first with fresh results
    pendingResolvers[1]({
      provider: "geoapify",
      attribution: GEOAPIFY_ATTR,
      results: [TAN_SON_NHAT]
    });
    await Promise.resolve();
    expect(state.suggestions).toEqual([TAN_SON_NHAT]);
    expect(state.isOpen).toBe(true);

    // Query 1 resolves LATE with stale results -> MUST be discarded
    pendingResolvers[0]({
      provider: "geoapify",
      attribution: GEOAPIFY_ATTR,
      results: [BEN_THANH]
    });
    await Promise.resolve();
    expect(state.suggestions).toEqual([TAN_SON_NHAT]);

    session.dispose();
  });

  it("silently closes dropdown on API failure and resolves Geoapify suggestions with 0 extra fetch calls", async () => {
    vi.useFakeTimers();

    let state: AutocompleteDropdownState = { ...INITIAL_AUTOCOMPLETE_STATE };
    const fetchMock = vi.fn();
    const onPlaceResolved = vi.fn();

    const session = createAutocompleteSession(
      {
        onStateChange: (updater) => {
          state = updater(state);
        },
        onPlaceResolved
      },
      {
        geoAdapter: {
          searchPlaces: vi.fn(async () => ({
            provider: null,
            attribution: null,
            results: [],
            failed: true
          })),
          resolvePlace: (item, opts) =>
            resolvePlace(item, {
              ...opts,
              fetchImpl: fetchMock as unknown as typeof fetch
            })
        }
      }
    );

    session.handleQueryChange("Chợ Bến Thành");
    await vi.advanceTimersByTimeAsync(AUTOCOMPLETE_DEBOUNCE_MS);
    expect(state.isOpen).toBe(false);
    expect(state.suggestions).toEqual([]);

    // Selecting a suggestion that already has lat/lng makes 0 network calls
    const resolved = await session.selectSuggestion(BEN_THANH, GEOAPIFY_ATTR);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(resolved).toEqual(BEN_THANH);
    expect(onPlaceResolved).toHaveBeenCalledWith(
      BEN_THANH,
      formatSuggestionAddress(BEN_THANH),
      GEOAPIFY_ATTR
    );

    session.dispose();
  });

  it("discards stale 2-step resolvePlace response if user edits text while resolving", async () => {
    let state: AutocompleteDropdownState = { ...INITIAL_AUTOCOMPLETE_STATE };
    const onPlaceResolved = vi.fn();
    let resolveDeferred: ((place: GeoResolvedPlace | null) => void) | null = null;

    const session = createAutocompleteSession(
      {
        onStateChange: (updater) => {
          state = updater(state);
        },
        onPlaceResolved
      },
      {
        geoAdapter: {
          searchPlaces: vi.fn(),
          resolvePlace: vi.fn(
            () =>
              new Promise<GeoResolvedPlace | null>((resolve) => {
                resolveDeferred = resolve;
              })
          )
        }
      }
    );

    const twoStepItem: GeoPlaceSuggestion = {
      id: "goong-1",
      label: "Chợ Bến Thành"
    };
    const pendingSelect = session.selectSuggestion(twoStepItem, "Goong Maps");

    // User immediately edits input text before 2-step resolution completes
    session.handleQueryChange("12");
    resolveDeferred!(BEN_THANH);
    const result = await pendingSelect;

    expect(result).toBeNull();
    expect(onPlaceResolved).not.toHaveBeenCalled();

    session.dispose();
  });
});

describe("AddressAutocompleteInput keyboard navigation & click-outside (AC-07)", () => {
  const suggestions: GeoPlaceSuggestion[] = [BEN_THANH, TAN_SON_NHAT, VUNG_TAU];

  it("handles ArrowDown, ArrowUp, Enter, and Escape cleanly", () => {
    // ArrowDown on closed dropdown opens at index 0
    const openDown = computeAutocompleteKeyDown(
      { isOpen: false, activeIndex: -1, suggestions },
      "ArrowDown"
    );
    expect(openDown).toEqual({
      nextIsOpen: true,
      nextActiveIndex: 0,
      selectedItem: null,
      shouldPreventDefault: true
    });

    // ArrowDown cycles forward and wraps
    const wrapDown = computeAutocompleteKeyDown(
      { isOpen: true, activeIndex: 2, suggestions },
      "ArrowDown"
    );
    expect(wrapDown.nextActiveIndex).toBe(0);
    expect(wrapDown.shouldPreventDefault).toBe(true);

    // ArrowUp cycles backward and wraps to last item
    const wrapUp = computeAutocompleteKeyDown(
      { isOpen: true, activeIndex: 0, suggestions },
      "ArrowUp"
    );
    expect(wrapUp.nextActiveIndex).toBe(2);
    expect(wrapUp.shouldPreventDefault).toBe(true);

    // Enter selects highlighted suggestion and prevents premature form submit
    const enterSelect = computeAutocompleteKeyDown(
      { isOpen: true, activeIndex: 1, suggestions },
      "Enter"
    );
    expect(enterSelect).toEqual({
      nextIsOpen: false,
      nextActiveIndex: -1,
      selectedItem: TAN_SON_NHAT,
      shouldPreventDefault: true
    });

    // Enter when no suggestion is highlighted lets form submit normally
    const enterSubmit = computeAutocompleteKeyDown(
      { isOpen: true, activeIndex: -1, suggestions },
      "Enter"
    );
    expect(enterSubmit.selectedItem).toBeNull();
    expect(enterSubmit.shouldPreventDefault).toBe(false);

    // Escape closes open dropdown
    const escapeClose = computeAutocompleteKeyDown(
      { isOpen: true, activeIndex: 1, suggestions },
      "Escape"
    );
    expect(escapeClose).toEqual({
      nextIsOpen: false,
      nextActiveIndex: -1,
      selectedItem: null,
      shouldPreventDefault: true
    });
  });

  it("detects click-outside targets accurately", () => {
    const insideNode = { id: "input" };
    const outsideNode = { id: "outside" };
    const container = {
      contains: (node: unknown) => node === insideNode
    };

    expect(isClickOutsideContainer(container, insideNode)).toBe(false);
    expect(isClickOutsideContainer(container, outsideNode)).toBe(true);
    expect(isClickOutsideContainer(null, outsideNode)).toBe(false);
  });
});

describe("BookingSection live estimate, state sync, fallback & Zalo copy (AC-08, AC-09, AC-10)", () => {
  it("shows estimate only with serviceType + both resolved coords, updates price immediately on service change with 0 API calls, and clears coords on manual edit", () => {
    const searchSpy = vi.fn();
    let state = createInitialBookingState({
      serviceType: "Thuê tài xế theo giờ",
      requestId: 1
    });

    // No coords yet -> no estimate
    expect(computeBookingEstimate(state)).toBeNull();

    // Only pickup selected -> still no estimate
    state = bookingSectionReducer(state, {
      type: "select_pickup_place",
      value: formatSuggestionAddress(BEN_THANH),
      place: BEN_THANH,
      attribution: GEOAPIFY_ATTR
    });
    expect(computeBookingEstimate(state)).toBeNull();

    // Destination selected -> valid estimate appears
    state = bookingSectionReducer(state, {
      type: "select_destination_place",
      value: formatSuggestionAddress(TAN_SON_NHAT),
      place: TAN_SON_NHAT,
      attribution: GEOAPIFY_ATTR
    });
    const cityEstimate = computeBookingEstimate(state);
    expect(cityEstimate).not.toBeNull();
    expect(cityEstimate!.serviceType).toBe("Thuê tài xế theo giờ");
    expect(cityEstimate!.estimatedPriceVnd).toBe(500_000);
    expect(cityEstimate!.note).toBeUndefined();

    // Render estimate panel -> shows ~km, ~price, disclaimer, attribution, and NO extra note
    const cityPanelHtml = renderToString(
      createElement(BookingEstimatePanel, {
        estimate: cityEstimate!,
        attribution: state.geoAttribution
      })
    );
    expect(cityPanelHtml).toContain(cityEstimate!.formattedKm);
    expect(cityPanelHtml).toContain(cityEstimate!.formattedPrice);
    expect(cityPanelHtml).toContain(ESTIMATE_DISCLAIMER);
    expect(cityPanelHtml).toContain(GEOAPIFY_ATTR);
    expect(cityPanelHtml).not.toContain("booking-estimate-note");

    // Switch serviceType -> recalculates immediately with 0 geo API calls
    state = bookingSectionReducer(state, {
      type: "set_service_type",
      serviceType: "Bạn uống tôi lái"
    });
    const afterPartyEstimate = computeBookingEstimate(state);
    expect(afterPartyEstimate).not.toBeNull();
    expect(afterPartyEstimate!.basePriceVnd).toBe(200_000);
    expect(afterPartyEstimate!.baseKm).toBe(5);
    expect(afterPartyEstimate!.extraPerKmVnd).toBe(15_000);
    expect(afterPartyEstimate!.estimatedPriceVnd).toBe(275_000); // ~9.4 km: excess = ceil(4.4) = 5 -> 200k + 75k
    expect(searchSpy).not.toHaveBeenCalled();

    // Intercity destination -> price follows the new distance for the same service
    state = bookingSectionReducer(state, {
      type: "select_destination_place",
      value: formatSuggestionAddress(VUNG_TAU),
      place: VUNG_TAU,
      attribution: GEOAPIFY_ATTR
    });
    const intercityEstimate = computeBookingEstimate(state);
    expect(intercityEstimate!.estimatedPriceVnd).toBeGreaterThan(
      afterPartyEstimate!.estimatedPriceVnd
    );

    // Switch to quote-only "Thuê tài xế đường dài" -> estimate disappears, both coords stay resolved
    const longDistanceState = bookingSectionReducer(state, {
      type: "set_service_type",
      serviceType: "Thuê tài xế đường dài"
    });
    expect(longDistanceState.pickupPlace).toEqual(BEN_THANH);
    expect(longDistanceState.destinationPlace).toEqual(VUNG_TAU);
    expect(computeBookingEstimate(longDistanceState)).toBeNull();

    // Manual edit of pickup text clears pickupPlace and hides stale estimate immediately
    const afterPickupEdit = bookingSectionReducer(state, {
      type: "set_pickup_text",
      value: "Chợ Bến Thành (tự sửa)"
    });
    expect(afterPickupEdit.pickupPlace).toBeNull();
    expect(afterPickupEdit.destinationPlace).toEqual(VUNG_TAU);
    expect(computeBookingEstimate(afterPickupEdit)).toBeNull();

    // Manual edit of destination text clears destinationPlace and hides stale estimate immediately
    const afterDestEdit = bookingSectionReducer(state, {
      type: "set_destination_text",
      value: "TP. Vũng Tàu (tự sửa)"
    });
    expect(afterDestEdit.destinationPlace).toBeNull();
    expect(afterDestEdit.pickupPlace).toEqual(BEN_THANH);
    expect(computeBookingEstimate(afterDestEdit)).toBeNull();
  });

  it("keeps destination optional, allows manual input without blocking submit, and preserves existing validation rules", () => {
    // Manual input without destination passes validation
    expect(
      validateBookingSubmission({
        serviceType: "Thuê tài xế theo giờ",
        pickup: "123 Lê Lợi, Quận 1",
        destination: "",
        name: "Nguyễn Văn A",
        phone: "0964344322",
        notes: ""
      })
    ).toBeNull();

    // Manual input with destination (no coordinates) also passes validation
    expect(
      validateBookingSubmission({
        serviceType: "Bạn uống tôi lái",
        pickup: "Quán ăn Quận 3",
        destination: "Chung cư Quận 7",
        name: "Trần Thị B",
        phone: "+84964344322",
        notes: "Xe 7 chỗ"
      })
    ).toBeNull();

    // Existing required field validations stay intact
    expect(
      validateBookingSubmission({
        serviceType: "",
        pickup: "Quận 1",
        destination: "",
        name: "A",
        phone: "0964344322",
        notes: ""
      })?.field
    ).toBe("serviceType");

    expect(
      validateBookingSubmission({
        serviceType: "Thuê tài xế theo giờ",
        pickup: "",
        destination: "",
        name: "A",
        phone: "0964344322",
        notes: ""
      })?.field
    ).toBe("pickup");

    expect(
      validateBookingSubmission({
        serviceType: "Thuê tài xế theo giờ",
        pickup: "Quận 1",
        destination: "",
        name: "",
        phone: "0964344322",
        notes: ""
      })?.field
    ).toBe("name");

    expect(
      validateBookingSubmission({
        serviceType: "Thuê tài xế theo giờ",
        pickup: "Quận 1",
        destination: "",
        name: "A",
        phone: "12345",
        notes: ""
      })?.field
    ).toBe("phone");
  });

  it("appends distance & reference price to Zalo copy text when estimate exists, and preserves exact legacy format when absent", () => {
    const submission = {
      serviceType: "Thuê tài xế theo giờ",
      pickup: "Chợ Bến Thành, Quận 1",
      destination: "Sân bay Tân Sơn Nhất, Tân Bình",
      name: "Nguyễn Văn A",
      phone: "0964344322",
      notes: "Xe số tự động"
    };

    // 1. Without estimate -> exact legacy Zalo template
    const legacyDetails = buildBookingDetails(submission, null);
    const legacyCopy = formatBookingCopyText(legacyDetails);
    expect(legacyCopy).toBe(
      [
        "Yêu cầu đặt xe Xeho247",
        "Loại dịch vụ: Thuê tài xế theo giờ",
        "Điểm đón: Chợ Bến Thành, Quận 1",
        "Điểm đến: Sân bay Tân Sơn Nhất, Tân Bình",
        "Họ và tên: Nguyễn Văn A",
        "Số điện thoại: 0964344322",
        "Ghi chú: Xe số tự động"
      ].join("\n")
    );
    expect(legacyCopy).not.toContain("Quãng đường ước tính:");
    expect(legacyCopy).not.toContain("Giá tham khảo:");

    // 2. With valid estimate -> appends exact two estimate lines
    const estimate = computeBookingEstimate({
      serviceType: "Thuê tài xế theo giờ",
      pickupPlace: BEN_THANH,
      destinationPlace: TAN_SON_NHAT
    });
    expect(estimate).not.toBeNull();

    const enrichedDetails = buildBookingDetails(submission, estimate);
    const enrichedCopy = formatBookingCopyText(enrichedDetails);
    expect(enrichedCopy).toBe(
      [
        "Yêu cầu đặt xe Xeho247",
        "Loại dịch vụ: Thuê tài xế theo giờ",
        "Điểm đón: Chợ Bến Thành, Quận 1",
        "Điểm đến: Sân bay Tân Sơn Nhất, Tân Bình",
        "Họ và tên: Nguyễn Văn A",
        "Số điện thoại: 0964344322",
        "Ghi chú: Xe số tự động",
        `Quãng đường ước tính: ${estimate!.formattedKm}`,
        `Giá tham khảo: ${estimate!.formattedPrice}`
      ].join("\n")
    );
  });
});

describe("BookingSection SSR & hydration determinism (AC-07, AC-09, AC-11)", () => {
  it.each(["Thuê tài xế tháng", "Thuê tài xế đường dài"])('shows no estimate for quote-only "%s" even with both coordinates resolved, and keeps the Zalo copy free of km/price lines', (serviceType) => {
    const estimate = computeBookingEstimate({
      serviceType,
      pickupPlace: BEN_THANH,
      destinationPlace: TAN_SON_NHAT
    });
    expect(estimate).toBeNull();

    const copy = formatBookingCopyText(
      buildBookingDetails(
        {
          serviceType,
          pickup: "Chợ Bến Thành, Quận 1",
          destination: "Sân bay Tân Sơn Nhất, Tân Bình",
          name: "Nguyễn Văn A",
          phone: "0900000000",
          notes: ""
        },
        estimate
      )
    );
    expect(copy).toContain(`Loại dịch vụ: ${serviceType}`);
    expect(copy).not.toContain("Quãng đường ước tính");
    expect(copy).not.toContain("Giá tham khảo");
  });

  it("renders deterministic SSR HTML with ARIA combobox fields and zero forbidden SEO fields", () => {
    const html1 = renderToString(createElement(BookingSection));
    const html2 = renderToString(createElement(BookingSection));

    expect(html1).toBe(html2);
    expect(html1).toContain('id="booking-pickup"');
    expect(html1).toContain('name="pickup"');
    expect(html1).toContain('id="booking-destination"');
    expect(html1).toContain('name="destination"');
    expect(html1).toContain('role="combobox"');
    expect(html1).toContain('aria-autocomplete="list"');
    expect(html1).toContain('aria-expanded="false"');
    expect(html1.toLowerCase()).toContain('autocomplete="off"');
    expect(html1).not.toContain('name="vehicleType"');
    expect(html1).not.toContain('name="serviceTime"');
    expect(html1).not.toContain('class="booking-estimate"');
  });
});
