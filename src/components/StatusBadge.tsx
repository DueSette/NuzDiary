import { STATUS_ICONS, STATUS_LABELS } from "../labels";
import type { RunStatus } from "../types";

/** A run's status as a bold, coloured badge: hard to miss whether a run is still going. */
export function StatusBadge({ status, size = "normal" }: { status: RunStatus; size?: "normal" | "large" }) {
  return (
    <span className={`status-badge status-${status} status-badge-${size}`}>
      <span className="status-badge-icon" aria-hidden>
        {STATUS_ICONS[status]}
      </span>
      {STATUS_LABELS[status]}
    </span>
  );
}
