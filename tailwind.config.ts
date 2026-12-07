import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Warm Graphite SaaS Palette
        ink: "#171719",
        panel: "#1E1E21",
        line: "#343438",
        signal: "#34D399",

        // Semantic tokens mapped to warm graphite + emerald accent
        primary: "#34D399",
        "primary-container": "#2DD4A8",
        "on-primary": "#091912",
        "on-primary-container": "#091912",
        secondary: "#2DD4A8",
        "secondary-container": "#10B981",
        "on-secondary": "#091912",
        tertiary: "#FBBF24",
        "tertiary-container": "#D97706",

        background: "#171719",
        surface: "#171719",
        "surface-container-lowest": "#121214",
        "surface-container-low": "#1E1E21",
        "surface-container": "#232326",
        "surface-container-high": "#2C2C30",
        "surface-container-highest": "#343438",
        "surface-bright": "#3A3A40",

        "on-surface": "#F4F4F5",
        "on-surface-variant": "#A1A1AA",
        outline: "#71717A",
        "outline-variant": "#343438",
        error: "#F87171",
        "error-container": "#7F1D1D",
      },
      fontFamily: {
        sans: ["'Inter'", "system-ui", "-apple-system", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        glow: "0 1px 2px rgba(0, 0, 0, 0.35)",
        card: "0 1px 3px rgba(0, 0, 0, 0.28)",
      },
    },
  },
  plugins: [],
};

export default config;
