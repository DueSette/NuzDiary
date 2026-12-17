import { forwardRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * The run's bottom bar: the things you reach for while playing (sync, team, hatching spots),
 * kept in one place at the bottom centre of the window. The companion parks beside it once
 * its own spot has scrolled away (Companion.tsx). RunSyncBar puts its sync button in here.
 */
export const RunDock = forwardRef<HTMLDivElement, { children: ReactNode }>(function RunDock({ children }, ref) {
  return createPortal(
    <nav className="run-dock" aria-label="Run actions">
      <span ref={ref} className="run-dock-slot" />
      {children}
    </nav>,
    document.body,
  );
});
