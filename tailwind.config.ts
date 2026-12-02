import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  // A regex in src/lib/backup.ts looks like a utility class and yields CSS that Turbopack rejects.
  blocklist: ["[-:.]"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Ultramarine: actions, links, progress.
        brand: {
          50: "#eef0fd",
          100: "#dde1fb",
          200: "#bcc3f6",
          300: "#97a1f0",
          400: "#7682ea",
          500: "#4b59e0",
          600: "#2435d6",
          700: "#1c2ab0",
          800: "#18238c",
          900: "#141c6b",
          950: "#0d1246",
        },
        // Highlighter: background behind ink text only.
        accent: {
          100: "#f3fac9",
          300: "#e4f580",
          500: "#d9f24b",
          700: "#55630a",
        },
        // Cool drafting-paper neutrals replacing Tailwind's zinc.
        zinc: {
          50: "#eef0ec",
          100: "#e4e7e1",
          200: "#d3d7d0",
          300: "#b9bdb6",
          400: "#969c94",
          500: "#60665f",
          600: "#50554f",
          700: "#3a3e39",
          800: "#262926",
          900: "#1a1c1b",
          950: "#111312",
        },
      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["var(--font-display)", "Arial Narrow", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
