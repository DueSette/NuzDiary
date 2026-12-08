import { useEffect, type ReactNode } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

interface PageHeaderProps {
  /** The page's name, e.g. "Runs" or "Box". Also used as the window title. */
  title: string;
  /** Shows a back link with this text, e.g. "Runs". */
  backLabel?: string;
  onBack?: () => void;
  /** Buttons on the right. */
  children?: ReactNode;
}

/** The top of every page: an optional back link, the page's name and its main actions. */
export function PageHeader({ title, backLabel, onBack, children }: PageHeaderProps) {
  usePageTitle(title);
  return (
    <header className="page-header">
      <div className="page-header-title">
        {onBack && (
          <button className="button-link" onClick={onBack}>
            ← {backLabel}
          </button>
        )}
        <h1>{title}</h1>
      </div>
      {children && <div className="page-header-actions">{children}</div>}
    </header>
  );
}

/**
 * Sets the window title to the page's name. In a browser, document.title is the tab's title.
 * In Tauri the native window has its own title, set through Tauri's window API; that needs
 * the "core:window:allow-set-title" permission in src-tauri/capabilities/default.json.
 */
function usePageTitle(title: string) {
  useEffect(() => setPageTitle(title), [title]);
}

/** Sets the browser tab's and the native window's title to a page's name. */
export function setPageTitle(title: string) {
  const full = `${title} · NuzDiary`;
  document.title = full;
  if (isTauri()) getCurrentWindow().setTitle(full).catch(() => {});
}
