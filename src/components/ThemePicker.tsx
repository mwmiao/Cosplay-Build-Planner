"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { DEFAULT_PALETTE, PALETTES, type Palette, THEME_COLORS } from "@/lib/palettes";

type Theme = "system" | "light" | "dark";
const OPTIONS: Theme[] = ["system", "light", "dark"];

function apply(theme: Theme) {
  const dark =
    theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

function applyPalette(palette: Palette) {
  document.documentElement.dataset.palette = palette;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute("content", THEME_COLORS[palette][meta.getAttribute("media")?.includes("dark") ? 1 : 0]);
  });
}

export function ThemePicker() {
  const { t } = useI18n();
  const [theme, setTheme] = useState<Theme>("system");
  const [palette, setPalette] = useState<Palette>(DEFAULT_PALETTE);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
      const savedPalette = PALETTES.find((p) => p === localStorage.getItem("palette"));
      if (savedPalette) setPalette(savedPalette);
    } catch {
      /* storage unavailable */
    }
  }, []);

  // Follow live OS changes while on "System".
  useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  function choose(next: Theme) {
    setTheme(next);
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* storage unavailable */
    }
    apply(next);
  }

  function choosePalette(next: Palette) {
    setPalette(next);
    try {
      localStorage.setItem("palette", next);
    } catch {
      /* storage unavailable */
    }
    applyPalette(next);
  }

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="label">{t.settings.appearance}</legend>
        <div className="inline-flex rounded-xl border border-zinc-300 p-1 dark:border-zinc-700">
          {OPTIONS.map((o) => (
            <label
              key={o}
              className={`flex min-h-10 cursor-pointer items-center rounded-lg px-4 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 ${
                theme === o ? "bg-brand-600 text-white" : "text-zinc-700 dark:text-zinc-300"
              }`}
            >
              <input
                type="radio"
                name="theme"
                value={o}
                checked={theme === o}
                onChange={() => choose(o)}
                className="sr-only"
              />
              {t.settings.theme[o]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">{t.settings.palette}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PALETTES.map((p) => (
            <label
              key={p}
              className={`flex min-h-11 cursor-pointer flex-col gap-2 rounded-sm border p-2 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 ${
                palette === p
                  ? "border-zinc-900 ring-1 ring-current dark:border-zinc-100"
                  : "border-zinc-300 dark:border-zinc-700"
              }`}
            >
              <input
                type="radio"
                name="palette"
                value={p}
                checked={palette === p}
                onChange={() => choosePalette(p)}
                className="sr-only"
              />
              {/* data-palette sets the colour variables, so each card previews its own theme. */}
              <span aria-hidden="true" data-palette={p} className="flex h-6 overflow-hidden rounded-sm">
                <span className="flex-1 bg-zinc-100" />
                <span className="flex-1 bg-brand-600" />
                <span className="flex-1 bg-accent-500" />
              </span>
              {t.settings.palettes[p]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
