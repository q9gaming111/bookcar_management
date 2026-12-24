import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)";

/**
 * Keyboard focus for the shared Modal, which does not manage it: moves focus
 * into the open dialog, keeps Tab inside, and gives focus back on close. If the
 * control that opened the dialog is gone or disabled, fallbackRef gets focus.
 * `busy` delays the hand-back while the page's controls are still disabled.
 */
export function useDialogFocus(
  containerRef: RefObject<HTMLElement | null>,
  open: boolean,
  busy: boolean,
  fallbackRef: RefObject<HTMLElement | null>
) {
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = open
      ? containerRef.current?.querySelector<HTMLElement>('[role="dialog"]')
      : null;
    if (!dialog) return;

    openerRef.current = document.activeElement as HTMLElement | null;
    dialog.tabIndex = -1;
    dialog.style.outline = "none";
    dialog.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = dialog.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = dialog.contains(active) && active !== dialog;
      if (e.shiftKey ? !inside || active === first : !inside || active === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [containerRef, open]);

  useEffect(() => {
    const opener = openerRef.current;
    if (open || busy || !opener) return;
    openerRef.current = null;
    const usable = opener.isConnected && !opener.matches(":disabled");
    (usable ? opener : fallbackRef.current)?.focus();
  }, [open, busy, fallbackRef]);
}
