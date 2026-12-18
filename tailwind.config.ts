import type { Config } from "tailwindcss";

const scale = (name: string, keys: number[]) =>
  Object.fromEntries(keys.map((k) => [k, `rgb(var(--${name}-${k}) / <alpha-value>)`]));
const FULL = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  // A regex in src/lib/backup.ts looks like a utility class and yields CSS that Turbopack rejects.
  blocklist: ["[-:.]"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Values live per colour theme in src/app/globals.css.
        // brand: actions, links, progress. accent: background behind ink text only. zinc: neutrals.
        brand: scale("brand", FULL),
        accent: scale("accent", [100, 300, 500, 700]),
        zinc: scale("zinc", FULL),
      },
      // One shape language: 6px on controls, 8px on surfaces and images.
      borderRadius: { sm: "0.375rem", md: "0.375rem", lg: "0.5rem", xl: "0.5rem", "2xl": "0.5rem" },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
