import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PALETTES } from "../src/lib/palettes";

// Every colour theme defines the same variables and keeps text readable (WCAG AA).

type Rgb = number[];
const css = readFileSync("src/app/globals.css", "utf8");
const themes = new Map<string, Map<string, Rgb>>(
  [...css.matchAll(/\[data-palette="(\w+)"\]\s*\{([^}]*)\}/g)].map(([, name, body]) => [
    name!,
    new Map([...body!.matchAll(/--([\w-]+):\s*(\d+) (\d+) (\d+);/g)].map(([, key, ...rgb]) => [key!, rgb.map(Number)])),
  ]),
);

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// [text, background]
const PAIRS: [string, string][] = [
  ["white", "brand-600"],
  ["brand-700", "zinc-50"],
  ["brand-300", "zinc-900"],
  ["zinc-500", "zinc-50"],
  ["zinc-600", "zinc-100"],
  ["zinc-400", "zinc-900"],
  ["zinc-950", "accent-500"],
  ["accent-700", "accent-100"],
  ["zinc-950", "brand-400"],
];

describe("colour themes", () => {
  it("has one CSS block per palette, all with the same variables", () => {
    expect([...themes.keys()].sort()).toEqual([...PALETTES].sort());
    const names = [...themes.get("studio")!.keys()].sort();
    expect(names).toHaveLength(26);
    for (const [theme, vars] of themes) expect([...vars.keys()].sort(), theme).toEqual(names);
  });

  it.each(PALETTES)("keeps text readable in %s", (palette) => {
    const vars = themes.get(palette)!;
    const colour = (name: string) => (name === "white" ? [255, 255, 255] : vars.get(name)!);
    for (const [text, background] of PAIRS) {
      expect(contrast(colour(text), colour(background)), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
