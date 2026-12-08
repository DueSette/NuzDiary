import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { setPageTitle } from "./PageHeader";

interface ModalProps {
  /** Shown at the top and used as the window title while open */
  title: string;
  /** Where closing goes back to, e.g. "Run Overview" */
  backLabel: string;
  onClose: () => void;
  /** Extra classes for the sheet, e.g. to tint it */
  className?: string;
  style?: CSSProperties;
  /** Replaces the default header (back link + title), e.g. for the Pokédex entry */
  header?: ReactNode;
  children: ReactNode;
}

// Open modals, innermost last: Escape only closes the one on top (a Pokédex entry opened
// from the New Encounter popup closes first).
const openModals: object[] = [];
// Components that want to know when popups open or close (see useAnyModalOpen).
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/**
 * Whether any popup is open. useSyncExternalStore lets a component read a value that lives
 * outside React (this module's list) and re-render when it changes.
 */
export function useAnyModalOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => openModals.length > 0,
  );
}

/**
 * A nearly full-screen popup over the current page, which stays visible (dimmed) behind it.
 * Clicking outside, Escape or the back link closes it.
 */
export function Modal({ title, backLabel, onClose, className, style, header, children }: ModalProps) {
  const self = useRef({});
  // The latest onClose, so the Escape listener doesn't need re-adding when it changes.
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const me = self.current;
    openModals.push(me);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && openModals[openModals.length - 1] === me) close.current();
    };
    window.addEventListener("keydown", onKey);
    // The page behind shouldn't scroll while the popup is open.
    document.body.classList.add("modal-open");
    notify();
    return () => {
      window.removeEventListener("keydown", onKey);
      openModals.splice(openModals.indexOf(me), 1);
      if (!openModals.length) document.body.classList.remove("modal-open");
      notify();
    };
  }, []);

  // The window title follows the popup, and goes back to the page's when it closes.
  useEffect(() => {
    const previous = document.title;
    setPageTitle(title);
    return () => {
      document.title = previous;
      setPageTitle(previous.replace(/ · NuzDiary$/, ""));
    };
  }, [title]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className={`modal-sheet ${className ?? ""}`}
        style={style}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        // Clicks inside the popup shouldn't reach the overlay, which closes it.
        onClick={(event) => event.stopPropagation()}
      >
        {header ?? (
          <header className="modal-header">
            <button className="button-link" onClick={onClose}>
              ← {backLabel}
            </button>
            <h1>{title}</h1>
            <button className="button-icon modal-close" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </header>
        )}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
