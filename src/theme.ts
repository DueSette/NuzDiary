// The app's colour themes: skins that only change how surfaces, text, borders and buttons look.
// Each theme is a set of CSS variables in App.css, picked by <html data-theme="…">. "Default"
// sets no attribute, so the app follows the system's light or dark mode as before.
//
// The choice is a display preference, not run data, so it's kept apart from the runs file in
// the webview's localStorage (which Tauri keeps between launches).

export type ThemeId = "default" | "light" | "floral" | "pastel";

export interface Theme {
  id: ThemeId;
  name: string;
  /** Background, surface and accent, for the swatch in the theme menu */
  swatch: [string, string, string];
}

export const THEMES: Theme[] = [
  { id: "default", name: "Default", swatch: ["#17171b", "#222228", "#d1263b"] },
  { id: "light", name: "Light", swatch: ["#f4f4f6", "#ffffff", "#d1263b"] },
  { id: "floral", name: "Floral", swatch: ["#ffd23f", "#2f9e44", "#f76707"] },
  { id: "pastel", name: "Pastel", swatch: ["#f3effb", "#cdeee0", "#f4a6c0"] },
];

const STORAGE_KEY = "nuzdiary-theme";

export function savedTheme(): ThemeId {
  const stored = localStorage.getItem(STORAGE_KEY);
  return THEMES.some((theme) => theme.id === stored) ? (stored as ThemeId) : "default";
}

/** Shows a theme and remembers it for the next launch. */
export function applyTheme(id: ThemeId, remember = true) {
  if (id === "default") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = id;
  if (remember) localStorage.setItem(STORAGE_KEY, id);
}
