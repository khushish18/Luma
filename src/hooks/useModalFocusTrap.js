import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container) {
  if (!container || typeof container.querySelectorAll !== 'function') {
    return [];
  }
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );
}

/**
 * Reusable accessible dialog focus manager:
 * - Captures previous focus and moves focus into `dialogRef` when opened
 * - Traps Tab and Shift+Tab inside `dialogRef`
 * - Invokes `onEscape` on Escape key
 * - Restores focus to the triggering element on close or unmount
 */
export function useModalFocusTrap({
  isOpen,
  dialogRef,
  onEscape = null,
  restoreFocus = true
}) {
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  // Move focus into dialog on open and restore focus when closing
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      previousFocusRef.current =
        typeof document !== 'undefined' ? document.activeElement : null;
      if (dialogRef?.current && typeof dialogRef.current.focus === 'function') {
        dialogRef.current.focus();
      }
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (
        restoreFocus &&
        prev &&
        typeof prev.focus === 'function' &&
        prev.isConnected !== false
      ) {
        prev.focus();
      }
    }
  }, [isOpen, dialogRef, restoreFocus]);

  // Restore focus if the dialog unmounts while open
  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        if (
          restoreFocus &&
          prev &&
          typeof prev.focus === 'function' &&
          prev.isConnected !== false
        ) {
          prev.focus();
        }
      }
    };
  }, [restoreFocus]);

  // Trap Tab / Shift+Tab within dialogRef and forward Escape
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (typeof onEscapeRef.current === 'function') {
          e.preventDefault();
          e.stopPropagation();
          onEscapeRef.current();
        }
        return;
      }

      if (e.key === 'Tab') {
        const container = dialogRef?.current;
        if (!container) return;

        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          e.preventDefault();
          if (typeof container.focus === 'function') {
            container.focus();
          }
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = typeof document !== 'undefined' ? document.activeElement : null;

        if (typeof container.contains === 'function' && !container.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }

        if (e.shiftKey && (active === first || active === container)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, dialogRef]);
}
