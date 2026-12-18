export const PALETTES = ["studio", "cutsheet", "moss", "plum"] as const;
export type Palette = (typeof PALETTES)[number];
export const DEFAULT_PALETTE: Palette = "studio";
/** Browser toolbar colour: [light zinc-50, dark zinc-950] of each theme. */
export const THEME_COLORS: Record<Palette, [string, string]> = {
  studio: ["#f6f6f4", "#121311"],
  cutsheet: ["#eef0ec", "#111312"],
  moss: ["#f2f4ef", "#11140f"],
  plum: ["#f6f3f5", "#141013"],
};
