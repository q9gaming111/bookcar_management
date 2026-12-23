import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import {
  MAX_SEARCH_QUERY_LENGTH,
  MIN_SEARCH_QUERY_LENGTH,
  resolvePlace,
  searchPlaces,
  type GeoPlaceSuggestion,
  type GeoResolvedPlace
} from "../services/geoService";

export const AUTOCOMPLETE_DEBOUNCE_MS = 400;

export interface AutocompleteGeoAdapter {
  searchPlaces: typeof searchPlaces;
  resolvePlace: typeof resolvePlace;
}

export const defaultAutocompleteGeoAdapter: AutocompleteGeoAdapter = {
  searchPlaces,
  resolvePlace
};

export interface AutocompleteDropdownState {
  suggestions: GeoPlaceSuggestion[];
  attribution: string | null;
  isOpen: boolean;
  activeIndex: number;
  isLoading: boolean;
}

export const INITIAL_AUTOCOMPLETE_STATE: AutocompleteDropdownState = {
  suggestions: [],
  attribution: null,
  isOpen: false,
  activeIndex: -1,
  isLoading: false
};

export function formatSuggestionAddress(
  item: Pick<GeoPlaceSuggestion, "label" | "secondaryText">
): string {
  const label = item.label.trim();
  const secondary = item.secondaryText?.trim();
  if (!secondary) return label;
  if (label.toLowerCase().includes(secondary.toLowerCase())) return label;
  return `${label}, ${secondary}`;
}

export interface AutocompleteKeyDownOutcome {
  nextIsOpen: boolean;
  nextActiveIndex: number;
  selectedItem: GeoPlaceSuggestion | null;
  shouldPreventDefault: boolean;
}

export function computeAutocompleteKeyDown(
  state: Pick<AutocompleteDropdownState, "isOpen" | "activeIndex" | "suggestions">,
  key: string
): AutocompleteKeyDownOutcome {
  const count = state.suggestions.length;

  if (key === "ArrowDown") {
    if (count === 0) {
      return {
        nextIsOpen: state.isOpen,
        nextActiveIndex: -1,
        selectedItem: null,
        shouldPreventDefault: false
      };
    }
    const nextIndex = !state.isOpen ? 0 : (state.activeIndex + 1) % count;
    return {
      nextIsOpen: true,
      nextActiveIndex: nextIndex,
      selectedItem: null,
      shouldPreventDefault: true
    };
  }

  if (key === "ArrowUp") {
    if (!state.isOpen || count === 0) {
      return {
        nextIsOpen: state.isOpen,
        nextActiveIndex: state.activeIndex,
        selectedItem: null,
        shouldPreventDefault: false
      };
    }
    const nextIndex = state.activeIndex <= 0 ? count - 1 : state.activeIndex - 1;
    return {
      nextIsOpen: true,
      nextActiveIndex: nextIndex,
      selectedItem: null,
      shouldPreventDefault: true
    };
  }

  if (key === "Enter") {
    if (state.isOpen && state.activeIndex >= 0 && state.activeIndex < count) {
      return {
        nextIsOpen: false,
        nextActiveIndex: -1,
        selectedItem: state.suggestions[state.activeIndex],
        shouldPreventDefault: true
      };
    }
    return {
      nextIsOpen: state.isOpen,
      nextActiveIndex: state.activeIndex,
      selectedItem: null,
      shouldPreventDefault: false
    };
  }

  if (key === "Escape") {
    if (state.isOpen) {
      return {
        nextIsOpen: false,
        nextActiveIndex: -1,
        selectedItem: null,
        shouldPreventDefault: true
      };
    }
    return {
      nextIsOpen: false,
      nextActiveIndex: -1,
      selectedItem: null,
      shouldPreventDefault: false
    };
  }

  return {
    nextIsOpen: state.isOpen,
    nextActiveIndex: state.activeIndex,
    selectedItem: null,
    shouldPreventDefault: false
  };
}

export function isClickOutsideContainer<T>(
  container: { contains: (node: T | null) => boolean } | null,
  target: T | null
): boolean {
  if (!container || !target) return false;
  return !container.contains(target);
}

export interface AutocompleteSessionCallbacks {
  onStateChange: (
    updater: (prev: AutocompleteDropdownState) => AutocompleteDropdownState
  ) => void;
  onPlaceResolved: (
    place: GeoResolvedPlace,
    formattedAddress: string,
    attribution: string | null
  ) => void;
}

export interface AutocompleteSession {
  handleQueryChange: (rawValue: string) => void;
  selectSuggestion: (
    item: GeoPlaceSuggestion,
    currentAttribution: string | null
  ) => Promise<GeoResolvedPlace | null>;
  cancelPending: () => void;
  dispose: () => void;
}

export function createAutocompleteSession(
  callbacks: AutocompleteSessionCallbacks,
  options: {
    geoAdapter?: AutocompleteGeoAdapter;
    debounceMs?: number;
  } = {}
): AutocompleteSession {
  const geoAdapter = options.geoAdapter ?? defaultAutocompleteGeoAdapter;
  const debounceMs = options.debounceMs ?? AUTOCOMPLETE_DEBOUNCE_MS;

  let timerId: ReturnType<typeof setTimeout> | null = null;
  let searchController: AbortController | null = null;
  let resolveController: AbortController | null = null;
  let searchSeq = 0;
  let resolveSeq = 0;
  let disposed = false;

  function cancelPending(): void {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (searchController) {
      searchController.abort();
      searchController = null;
    }
    if (resolveController) {
      resolveController.abort();
      resolveController = null;
    }
    searchSeq += 1;
    resolveSeq += 1;
  }

  function handleQueryChange(rawValue: string): void {
    if (disposed) return;

    cancelPending();
    const trimmed = rawValue.trim();

    if (
      trimmed.length < MIN_SEARCH_QUERY_LENGTH ||
      trimmed.length > MAX_SEARCH_QUERY_LENGTH
    ) {
      callbacks.onStateChange((prev) => ({
        ...prev,
        suggestions: [],
        isOpen: false,
        activeIndex: -1,
        isLoading: false
      }));
      return;
    }

    const seq = searchSeq;
    timerId = setTimeout(() => {
      timerId = null;
      if (disposed || seq !== searchSeq) return;

      const controller = new AbortController();
      searchController = controller;

      callbacks.onStateChange((prev) => ({
        ...prev,
        isLoading: true
      }));

      void geoAdapter
        .searchPlaces(trimmed, { signal: controller.signal })
        .then((result) => {
          if (disposed || seq !== searchSeq || controller.signal.aborted || result.aborted) {
            return;
          }
          if (searchController === controller) {
            searchController = null;
          }
          if (result.failed || result.results.length === 0) {
            callbacks.onStateChange((prev) => ({
              ...prev,
              suggestions: [],
              isOpen: false,
              activeIndex: -1,
              isLoading: false
            }));
            return;
          }

          callbacks.onStateChange(() => ({
            suggestions: result.results,
            attribution: result.attribution,
            isOpen: true,
            activeIndex: -1,
            isLoading: false
          }));
        })
        .catch(() => {
          if (disposed || seq !== searchSeq) return;
          callbacks.onStateChange((prev) => ({
            ...prev,
            suggestions: [],
            isOpen: false,
            activeIndex: -1,
            isLoading: false
          }));
        });
    }, debounceMs);
  }

  async function selectSuggestion(
    item: GeoPlaceSuggestion,
    currentAttribution: string | null
  ): Promise<GeoResolvedPlace | null> {
    if (disposed) return null;

    cancelPending();
    const seq = resolveSeq;
    const formattedAddress = formatSuggestionAddress(item);

    callbacks.onStateChange((prev) => ({
      ...prev,
      suggestions: [],
      isOpen: false,
      activeIndex: -1,
      isLoading: false
    }));

    const controller = new AbortController();
    resolveController = controller;

    const resolved = await geoAdapter.resolvePlace(item, {
      signal: controller.signal
    });

    if (resolveController === controller) {
      resolveController = null;
    }

    if (disposed || seq !== resolveSeq || controller.signal.aborted || !resolved) {
      return null;
    }

    callbacks.onPlaceResolved(resolved, formattedAddress, currentAttribution);
    return resolved;
  }

  function dispose(): void {
    disposed = true;
    cancelPending();
  }

  return {
    handleQueryChange,
    selectSuggestion,
    cancelPending,
    dispose
  };
}

export interface AddressAutocompleteInputProps {
  id: string;
  name: "pickup" | "destination";
  label: string;
  placeholder: string;
  required?: boolean;
  value: string;
  onTextChange: (nextValue: string) => void;
  onPlaceSelect: (
    place: GeoResolvedPlace,
    formattedAddress: string,
    attribution: string | null
  ) => void;
  icon: ReactNode;
  errorId?: string;
  errorMessage?: string;
  hasError?: boolean;
  geoAdapter?: AutocompleteGeoAdapter;
  debounceMs?: number;
}

export function AddressAutocompleteInput({
  id,
  name,
  label,
  placeholder,
  required = false,
  value,
  onTextChange,
  onPlaceSelect,
  icon,
  errorId,
  errorMessage,
  hasError = false,
  geoAdapter,
  debounceMs
}: AddressAutocompleteInputProps) {
  const [dropdown, setDropdown] = useState<AutocompleteDropdownState>(
    INITIAL_AUTOCOMPLETE_STATE
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const onPlaceSelectRef = useRef(onPlaceSelect);
  onPlaceSelectRef.current = onPlaceSelect;

  const sessionRef = useRef<AutocompleteSession | null>(null);

  useEffect(() => {
    const session = createAutocompleteSession(
      {
        onStateChange: (updater) => setDropdown(updater),
        onPlaceResolved: (place, formattedAddress, attribution) => {
          onPlaceSelectRef.current(place, formattedAddress, attribution);
        }
      },
      { geoAdapter, debounceMs }
    );
    sessionRef.current = session;
    return () => {
      session.dispose();
      sessionRef.current = null;
    };
  }, [geoAdapter, debounceMs]);

  useEffect(() => {
    if (!dropdown.isOpen) return;

    function handleOutsideInteraction(event: Event) {
      if (isClickOutsideContainer(containerRef.current, event.target as Node | null)) {
        setDropdown((prev) =>
          prev.isOpen ? { ...prev, isOpen: false, activeIndex: -1 } : prev
        );
      }
    }

    document.addEventListener("mousedown", handleOutsideInteraction);
    document.addEventListener("touchstart", handleOutsideInteraction);
    return () => {
      document.removeEventListener("mousedown", handleOutsideInteraction);
      document.removeEventListener("touchstart", handleOutsideInteraction);
    };
  }, [dropdown.isOpen]);

  const listboxId = `${id}-listbox`;
  const showDropdown = dropdown.isOpen && dropdown.suggestions.length > 0;
  const activeDescendantId =
    showDropdown && dropdown.activeIndex >= 0
      ? `${id}-option-${dropdown.activeIndex}`
      : undefined;

  function triggerSuggestionSelect(item: GeoPlaceSuggestion) {
    const formattedAddress = formatSuggestionAddress(item);
    onTextChange(formattedAddress);
    void sessionRef.current?.selectSuggestion(item, dropdown.attribution);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const outcome = computeAutocompleteKeyDown(dropdown, event.key);
    if (outcome.shouldPreventDefault) {
      event.preventDefault();
    }
    if (outcome.selectedItem) {
      triggerSuggestionSelect(outcome.selectedItem);
      return;
    }
    if (
      outcome.nextIsOpen !== dropdown.isOpen ||
      outcome.nextActiveIndex !== dropdown.activeIndex
    ) {
      setDropdown((prev) => ({
        ...prev,
        isOpen: outcome.nextIsOpen,
        activeIndex: outcome.nextActiveIndex
      }));
    }
  }

  return (
    <div className="booking-field" ref={containerRef}>
      <label htmlFor={id}>{label}</label>
      <div className="booking-autocomplete">
        <div className="booking-input">
          {icon}
          <input
            id={id}
            name={name}
            type="text"
            value={value}
            placeholder={placeholder}
            required={required}
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showDropdown}
            aria-controls={showDropdown ? listboxId : undefined}
            aria-activedescendant={activeDescendantId}
            aria-invalid={hasError || undefined}
            aria-describedby={hasError && errorId ? errorId : undefined}
            onChange={(event) => {
              const nextValue = event.currentTarget.value;
              onTextChange(nextValue);
              sessionRef.current?.handleQueryChange(nextValue);
            }}
            onFocus={() => {
              if (dropdown.suggestions.length > 0) {
                setDropdown((prev) => ({ ...prev, isOpen: true }));
              }
            }}
            onKeyDown={handleKeyDown}
          />
        </div>

        {showDropdown && (
          <div className="booking-autocomplete-dropdown">
            <ul
              id={listboxId}
              role="listbox"
              aria-label={`Gợi ý ${label.toLowerCase()}`}
              className="booking-autocomplete-list"
            >
              {dropdown.suggestions.map((item, index) => {
                const isSelected = index === dropdown.activeIndex;
                return (
                  <li
                    key={item.id}
                    id={`${id}-option-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    className="booking-autocomplete-option"
                    onMouseEnter={() => {
                      setDropdown((prev) =>
                        prev.activeIndex === index
                          ? prev
                          : { ...prev, activeIndex: index }
                      );
                    }}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      triggerSuggestionSelect(item);
                    }}
                  >
                    <span className="booking-autocomplete-primary">
                      {item.label}
                    </span>
                    {item.secondaryText && (
                      <span className="booking-autocomplete-secondary">
                        {item.secondaryText}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {dropdown.attribution && (
              <p className="booking-autocomplete-attribution">
                {dropdown.attribution}
              </p>
            )}
          </div>
        )}
      </div>

      {errorId && (
        <p id={errorId} className="booking-error" role="alert">
          {hasError && errorMessage}
        </p>
      )}
    </div>
  );
}
