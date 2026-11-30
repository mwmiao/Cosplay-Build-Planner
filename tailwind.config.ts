import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  // A regex in src/lib/backup.ts looks like a utility class and yields CSS that Turbopack rejects.
  blocklist: ["[-:.]"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Tailor's-ink indigo.
        brand: {
          50: "#f1f4fb",
          100: "#e1e8f6",
          200: "#c3d0ec",
          300: "#9bb0de",
          400: "#6f88cb",
          500: "#4a67b3",
          600: "#38529a",
          700: "#2d4180",
          800: "#263668",
          900: "#1f2b52",
          950: "#131b36",
        },
        // Thread coral.
        accent: {
          100: "#fde8df",
          300: "#f6ab8e",
          500: "#e2693f",
          700: "#a84420",
        },
        // Warm paper-and-ink neutrals replacing Tailwind's zinc, so every
        // `zinc-*` class (text, borders, cards, dark mode) follows the theme.
        zinc: {
          50: "#fbf7ef",
          100: "#f4eee1",
          200: "#e8dfcd",
          300: "#d6caae",
          400: "#a89c82",
          500: "#7a6f58",
          600: "#5c5340",
          700: "#453e30",
          800: "#2f2a21",
          900: "#1f1b15",
          950: "#14110d",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "Cambria", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
